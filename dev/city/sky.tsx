import { skyClient } from "../../src/sky";
import { skerry } from "../../src/sky/plug";
import "../../src/sky/theme.css";
import { show } from "./show";

show(skerry(skyClient()));
