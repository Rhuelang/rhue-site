import { render } from "solid-js/web";
import { Route, Router } from "@solidjs/router";
import { lazy } from "solid-js";
import { Layout } from "./components/Layout";
import Home from "./pages/Home";
import "./aalto/tokens.css";
import "./aalto/bundle.css";
import "./styles/site.css";

// design notes are the heavy one, load pages when visited
const Design = lazy(() => import("./pages/Design"));
const Changelog = lazy(() => import("./pages/Changelog"));
const Learn = lazy(() => import("./pages/Learn"));
const NotFound = lazy(() => import("./pages/NotFound"));
// monaco and the wasm only load for this one
const Playground = lazy(() => import("./playground/Playground"));

render(
  () => (
    <Router root={Layout}>
      <Route path="/" component={Home} />
      <Route path="/learn/:slug?" component={Learn} />
      <Route path="/design" component={Design} />
      <Route path="/changelog/:slug?" component={Changelog} />
      <Route path="/playground" component={Playground} />
      <Route path="*404" component={NotFound} />
    </Router>
  ),
  document.getElementById("root")!,
);
