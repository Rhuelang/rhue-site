type Reply = Result<String, ScriptError>;
engine.register("ask", |q: String| -> Reply {
    // pause the script, the host gets the question
    Err(ScriptError::yield_with(vec![q.into()]))
});

let mut dialog = engine.spawn("npc.rhue", r#"
    local name = ask("What's your name?")
    return "Nice to meet you, " .. name
"#)?;

// dialog.state() == Suspended(["What's your name?"])
engine.resume(&mut dialog, vec!["Aalto".into()])?;
// Finished(["Nice to meet you, Aalto"]) now
