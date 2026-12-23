// Wrappers around runs of blocks through edits, as the other view's.
import { blockWrapperCases } from "../../../../test/block-wrappers.js";
import { ReactWordgard } from "../ReactWordgard.js";

describe("wrappers around blocks", () => blockWrapperCases(ReactWordgard.create));
