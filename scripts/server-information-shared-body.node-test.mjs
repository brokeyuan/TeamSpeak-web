import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  createServerInformationBody,
} from "../public/js/server-information.js";

function fakeElement(tagName, className = "") {
  return {
    tagName: tagName.toUpperCase(),
    className,
    children: [],
    style: {},
    append(...nodes) {
      this.children.push(...nodes);
    },
  };
}

function collectClassNames(node, result = []) {
  if (node.className) result.push(...node.className.split(/\s+/).filter(Boolean));
  for (const child of node.children ?? []) collectClassNames(child, result);
  return result;
}

test("shared server-info body creates the TS6 root, scroll host, and readability container", () => {
  const infoView = fakeElement("div", "info-view");
  const eventsView = fakeElement("section", "tsv-server-log");
  const body = createServerInformationBody({
    make: fakeElement,
    infoView,
    eventsView,
  });

  assert.equal(body.element.tagName, "DIV");
  assert.equal(
    body.element.className,
    "tsv-view tsv-server-info tsv-item-view tsv-view-transparent",
  );
  assert.equal(body.scrollArea.className, "tsv-view tsv-scroll-area-v tsv-clearance");
  assert.deepEqual(body.element.children, [body.scrollArea, eventsView]);
  assert.equal(body.readability.className, "tsv-readability ts-widget-container");
  assert.deepEqual(body.scrollArea.children, [body.readability]);
  assert.deepEqual(body.readability.children, [infoView]);
  assert.equal(body.infoView, infoView);
  assert.equal(body.eventsView, eventsView);
  assert.equal(body.element.style.display, "flex");
  assert.equal(body.scrollArea.style.flex, "1 1 auto");
  assert.equal(body.readability.style.width, "100%");
  assert.equal(eventsView.style.flex, "1 1 auto");
});

test("shared server-info body does not own the legacy window or mode header", () => {
  const body = createServerInformationBody({
    make: fakeElement,
    infoView: fakeElement("div", "info-view"),
    eventsView: fakeElement("section", "server-information-events"),
  });
  const classes = collectClassNames(body.element);

  assert.equal(classes.includes("server-information-window-bar"), false);
  assert.equal(classes.includes("server-information-content-header"), false);
  assert.equal(classes.includes("server-information-view-modes"), false);
  assert.equal(body.ownsHeader, false);
  assert.equal(body.ownsContentSwitching, false);
});

test("shared body builder is injectable and can omit optional content", () => {
  const calls = [];
  const make = (tagName, className) => {
    calls.push([tagName, className]);
    return fakeElement(tagName, className);
  };
  const body = createServerInformationBody({ make });

  assert.deepEqual(calls, [
    ["div", "tsv-view tsv-server-info tsv-item-view tsv-view-transparent"],
    ["div", "tsv-view tsv-scroll-area-v tsv-clearance"],
    ["div", "tsv-readability ts-widget-container"],
  ]);
  assert.deepEqual(body.element.children, [body.scrollArea]);
  assert.deepEqual(body.scrollArea.children, [body.readability]);
  assert.deepEqual(body.readability.children, []);
  assert.equal(body.infoView, null);
  assert.equal(body.eventsView, null);
});

test("legacy composer retains its header and exposes the shared body boundary", () => {
  const source = readFileSync(
    new URL("../public/js/server-information.js", import.meta.url),
    "utf8",
  );

  assert.match(
    source,
    /const body = createServerInformationBody\(\{ make, infoView: layout, eventsView \}\);/,
  );
  assert.match(source, /panel\.replaceChildren\(header, body\.element, controls\);/);
  assert.match(
    source,
    /body\.scrollArea\.style\.display = showingEvents \? "none" : "flex";/,
  );
  assert.match(source, /return \{\s*body,\s*controls,\s*start\(value, name\)/s);
});
