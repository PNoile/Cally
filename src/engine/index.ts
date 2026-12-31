/** The maths, with no knowledge of the screen. The app only talks to what is listed here. */
export { evaluatePage, sourcesOf, type Answer, type Line, type Span } from "./notepad";
export { type DecimalStyle } from "./format";
export { fromMarkdown, toMarkdown } from "./markdown";
export { replaceKey, startsWithTimes } from "./typing";
export { FEATURES, searchFeatures, suggest, type Feature } from "./suggest";
