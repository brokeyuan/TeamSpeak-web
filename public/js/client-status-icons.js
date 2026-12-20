const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

let gradientSequence = 0;

function stop(offset, style, className = "") {
  return {
    tag: "stop",
    attributes: {
      offset,
      ...(className ? { class: className } : {}),
      style,
    },
  };
}

const CLIENT_STATUS_ICONS = Object.freeze({
  client_normal: {
    viewBox: "0 0 24 24",
    style: "fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:1.41421;",
    gradient: {
      attributes: {
        x1: "16.114",
        y1: "1",
        x2: "6.808",
        y2: "23",
        gradientUnits: "userSpaceOnUse",
      },
      stops: [
        stop("0", "stop-color:var(--tsv-client-silent--gradient-start)", "tsv-icon--gradient-start"),
        stop("1", "stop-color:var(--tsv-client-silent--gradient-stop)", "tsv-icon--gradient-stop"),
      ],
    },
    nodes: [
      {
        tag: "path",
        attributes: {
          d: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z",
          fill: "url(#{gradientId})",
          "fill-opacity": "0.2",
          class: "tsv-icon-tint-stroke",
          "stroke-width": "1.5",
          style: "stroke:var(--tsv-icon-tint)",
        },
      },
    ],
  },
  client_talking: {
    viewBox: "0 0 24 24",
    style: "fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:1.41421;",
    gradient: {
      attributes: {
        x1: "16.114",
        y1: "1",
        x2: "6.808",
        y2: "23",
        gradientUnits: "userSpaceOnUse",
      },
      stops: [
        stop("0", "stop-color:var(--tsv-client-talking--gradient-start)", "tsv-icon--gradient-start"),
        stop("1", "stop-color:var(--tsv-client-talking--gradient-stop)", "tsv-icon--gradient-stop"),
      ],
    },
    nodes: [
      {
        tag: "path",
        attributes: {
          d: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z",
          fill: "url(#{gradientId})",
          "fill-opacity": "0.9",
          class: "tsv-icon-tint-stroke",
          "stroke-width": "1.5",
          style: "stroke:var(--tsv-icon-tint)",
        },
      },
    ],
  },
  client_voiceless: {
    viewBox: "0 0 22 22",
    style: "fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:1.41421;",
    gradient: {
      attributes: {
        x1: "0",
        y1: "0",
        x2: "1",
        y2: "0",
        gradientUnits: "userSpaceOnUse",
        gradientTransform: "matrix(5.42704e-14,-16,16,5.42704e-14,11,19)",
      },
      stops: [
        stop("0", "stop-color:var(--ts-client-voiceless-gradient-start);stop-opacity:1"),
        stop("1", "stop-color:var(--ts-client-voiceless-gradient-stop);stop-opacity:1"),
      ],
    },
    nodes: [
      { tag: "rect", attributes: { x: "0", y: "0", width: "22", height: "22", style: "fill:none;" } },
      {
        tag: "ellipse",
        attributes: {
          cx: "10.999",
          cy: "10.999",
          rx: "8.999",
          ry: "8.999",
          class: "tsv-icon-base-contrast-fill",
          style: "fill:var(--tsv-icon-base-contrast)",
        },
      },
      { tag: "circle", attributes: { cx: "11", cy: "11", r: "8", style: "fill:url(#{gradientId});" } },
    ],
  },
  client_detailed_normal: {
    viewBox: "0 0 51 33",
    style: "",
    gradient: {
      attributes: {
        x1: "0",
        y1: "0",
        x2: "1",
        y2: "0",
        gradientUnits: "userSpaceOnUse",
        gradientTransform: "matrix(1.85917e-15,-30.3625,30.3625,1.85917e-15,25.5,31.6813)",
      },
      stops: [
        stop("0", "stop-color:rgb(41,51,59);stop-opacity:1"),
        stop("1", "stop-color:rgb(28,35,37);stop-opacity:1"),
      ],
    },
    nodes: [
      { tag: "rect", attributes: { x: "0", y: "0", width: "51", height: "33", style: "fill:none;" } },
      { tag: "circle", attributes: { cx: "25.5", cy: "16.5", r: "15.181", style: "fill:url(#{gradientId});" } },
    ],
  },
  client_detailed_voiceless: {
    viewBox: "0 0 51 33",
    style: "fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:1.41421;",
    gradient: {
      attributes: {
        x1: "0",
        y1: "0",
        x2: "1",
        y2: "0",
        gradientUnits: "userSpaceOnUse",
        gradientTransform: "matrix(1.85917e-15,-30.3625,30.3625,1.85917e-15,25.5,31.6813)",
      },
      stops: [
        stop("0", "stop-color:var(--ts-client-detailed-voiceless-gradient-start);stop-opacity:1"),
        stop("1", "stop-color:var(--ts-client-detailed-voiceless-gradient-stop);stop-opacity:1"),
      ],
    },
    nodes: [
      { tag: "rect", attributes: { x: "0", y: "0", width: "51", height: "33", style: "fill:none;" } },
      { tag: "circle", attributes: { cx: "25.5", cy: "16.5", r: "15.181", style: "fill:url(#{gradientId});" } },
    ],
  },
  client_detailed_talking: {
    viewBox: "0 0 51 33",
    style: "",
    gradient: null,
    nodes: [
      { tag: "rect", attributes: { x: "0", y: "0", width: "51", height: "33", style: "fill:none;" } },
      {
        tag: "path",
        attributes: {
          d: "M13.662,3.167C9.985,6.434 7.667,11.199 7.667,16.5C7.667,21.801 9.985,26.566 13.662,29.833L9.933,29.833C6.858,26.248 5,21.589 5,16.5C5,11.411 6.858,6.752 9.933,3.167L13.662,3.167ZM41.067,3.167C44.142,6.752 46,11.411 46,16.5C46,21.589 44.142,26.248 41.067,29.833L37.338,29.833C41.015,26.566 43.333,21.801 43.333,16.5C43.333,11.199 41.015,6.434 37.338,3.167L41.067,3.167Z",
          class: "tsv-icon-tint-fill",
          style: "fill:var(--tsv-icon-tint)",
        },
      },
    ],
  },
});

function nextGradientId(name) {
  gradientSequence += 1;
  return "ts-client-status-" + name.replaceAll("_", "-") + "-" + gradientSequence;
}

function escapeAttribute(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  }[character]));
}

function resolvedAttributes(attributes, gradientId) {
  return Object.entries(attributes || {}).map(([name, value]) => [
    name,
    gradientId ? String(value).replaceAll("{gradientId}", gradientId) : value,
  ]);
}

function renderAttributes(attributes, gradientId) {
  return resolvedAttributes(attributes, gradientId)
    .map(([name, value]) => " " + name + '="' + escapeAttribute(value) + '"')
    .join("");
}

function renderGradient(gradient, gradientId) {
  return '<defs><linearGradient' +
    renderAttributes({ id: gradientId, ...gradient.attributes }) +
    ">" +
    gradient.stops.map(item => "<" + item.tag + renderAttributes(item.attributes) + "/>").join("") +
    "</linearGradient></defs>";
}

export function isClientStatusIcon(name) {
  return Object.prototype.hasOwnProperty.call(CLIENT_STATUS_ICONS, name);
}

export function clientStatusIconRootAttributes(name) {
  const definition = CLIENT_STATUS_ICONS[name];
  if (!definition) return null;
  return {
    viewBox: definition.viewBox,
    ...(definition.style ? { style: definition.style } : {}),
  };
}

export function clientStatusIconMarkup(name) {
  const definition = CLIENT_STATUS_ICONS[name];
  if (!definition) return "";
  const gradientId = nextGradientId(name);
  const gradient = definition.gradient
    ? renderGradient(definition.gradient, gradientId)
    : "";
  const nodes = definition.nodes
    .map(node => "<" + node.tag + renderAttributes(node.attributes, gradientId) + "/>")
    .join("");
  return gradient + nodes;
}

export function appendClientStatusIcon(svg, name) {
  const definition = CLIENT_STATUS_ICONS[name];
  if (!definition) return false;
  svg.setAttribute("viewBox", definition.viewBox);
  if (definition.style && !svg.hasAttribute("style")) {
    svg.setAttribute("style", definition.style);
  }
  const gradientId = nextGradientId(name);
  if (definition.gradient) {
    const defs = document.createElementNS(SVG_NAMESPACE, "defs");
    const gradient = document.createElementNS(SVG_NAMESPACE, "linearGradient");
    for (const [attribute, value] of resolvedAttributes({
      id: gradientId,
      ...definition.gradient.attributes,
    })) {
      gradient.setAttribute(attribute, value);
    }
    for (const item of definition.gradient.stops) {
      const element = document.createElementNS(SVG_NAMESPACE, item.tag);
      for (const [attribute, value] of resolvedAttributes(item.attributes)) {
        element.setAttribute(attribute, value);
      }
      gradient.append(element);
    }
    defs.append(gradient);
    svg.append(defs);
  }
  for (const node of definition.nodes) {
    const element = document.createElementNS(SVG_NAMESPACE, node.tag);
    for (const [attribute, value] of resolvedAttributes(node.attributes, gradientId)) {
      element.setAttribute(attribute, value);
    }
    svg.append(element);
  }
  return true;
}
