// Wrappers around runs of blocks through edits, as the other view's.
import { blockWrapperCases } from "../../../../test/block-wrappers.js";
import { VueWordgard } from "../VueWordgard.js";

describe("wrappers around blocks", () => blockWrapperCases(VueWordgard.create));
