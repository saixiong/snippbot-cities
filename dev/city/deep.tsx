import { deepClient } from "../../src/deep";
import { lavahold } from "../../src/deep/plug";
import "../../src/deep/theme.css";
import { show } from "./show";

show(lavahold(deepClient()));
