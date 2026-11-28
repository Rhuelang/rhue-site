# An introduction to Rhue

Rhue is a scripting language for Rust programs. It's Luau's syntax and gradual types running on a register VM, and you embed it about as easily as Rhai. It also comes as a command line tool, so you can write and check scripts without a host at all, which is what this page does first.

You'll want the CLI for this. It's on crates.io:

```bash
cargo install rhue-cli
```

If you'd rather not install anything, every script block on these pages has a button that opens it in the [playground](/playground).

## Creating a script

Make a file called `test.rhue`:

```lua
local function ispositive(x)
    return x > 0
end

print(ispositive(1))
print(ispositive("2"))

local function isfoo(a)
    return a == "foo"
end

print(isfoo("bar"))
print(isfoo(1))
```

Run it with `rhue test.rhue`. The first call prints `true`, then the second one falls over:

```bash
$ rhue test.rhue
true
Error: attempt to compare number < string
   ,-[ test.rhue:2:12 ]
   |
 2 |     return x > 0
   |            ^^|^^
   |              `---- error raised here
   |
   | Note: stack traceback:
   |         in `ispositive` (test.rhue:2:12)
   |         called from <main> (test.rhue:6:7)
```

`rhue --check test.rhue` checks without running, and it's happy with this file. Scripts are nonstrict by default, so the checker only complains about things it's sure will break, and with no types on `x` it can't be sure of anything.

## Type checking

Add `--!strict` to the top and some annotations, and it gets a lot pickier:

```lua
--!strict
local function ispositive(x: number): boolean
    return x > 0
end

print(ispositive(1))
print(ispositive("2"))
```

```bash
$ rhue --check test.rhue
Error: Type '"2"' could not be converted into 'number'
   ,-[ test.rhue:7:18 ]
   |
 7 | print(ispositive("2"))
   |                  ^|^
   |                   `--- this is '"2"'
```

That's caught before anything runs. `rhue --strict FILE` checks every file strictly and then runs it, for when you don't want to put the comment in each one.

## Annotations

Annotations go on locals, parameters and return types. Besides catching bad calls, they catch you changing your mind halfway. Say `ispositive` starts returning a string:

```lua
--!strict
local function ispositive(x: number): boolean
    if x > 0 then
        return "yes"
    else
        return "no"
    end
end

local result: boolean = ispositive(1)
print(result)
```

The call site still lines up with the annotation, so it's the function body that gets flagged:

```bash
$ rhue --check test.rhue
Error: Type pack '"yes"' could not be converted into 'boolean'
   ,-[ test.rhue:4:9 ]
Error: Type pack '"no"' could not be converted into 'boolean'
   ,-[ test.rhue:6:9 ]
```

Change the return type to `string` and now it's `result` that's wrong:

```bash
$ rhue --check test.rhue
Error: Type 'string' could not be converted into 'boolean'
    ,-[ test.rhue:10:25 ]
    |
 10 | local result: boolean = ispositive(1)
    |                         ^^^^^^|^^^^^^
    |                               `-------- this is 'string'
```

Fix that one too, or drop the annotation on `result` and let it be inferred. The [language page](language.md) has the rest of the type system: generics, narrowing, read-only properties and so on.

## Putting it in Rust

This is what Rhue's for. Add it to your crate:

```bash
cargo add rhue
```

Then give scripts something to call:

```rust
use rhue::Engine;

fn main() -> Result<(), rhue::Error> {
    let mut engine = Engine::new();
    engine.register("shout", |s: String| s.to_uppercase() + "!");

    let out: String = engine.eval_as(r#"return shout("hello from rhue")"#)?;
    println!("{out}"); // HELLO FROM RHUE!
    Ok(())
}
```

`register` takes plain Rust closures, and the argument and return types turn into the script-side types, so the checker knows `shout` takes a string. [Embedding](embedding.md) goes through everything else: your own types, classes, async natives, limits and environments.

## Where to next

If you've written Luau before, skim the end of [the language page](language.md#differences-from-luau) for what's different and you're basically set. Otherwise read it top to bottom, then [Tooling](tooling.md) for the REPL, test runner, formatter and editor setup.
