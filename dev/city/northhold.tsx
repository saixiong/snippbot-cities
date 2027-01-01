/** Northhold's page, from its own small server (server/northhold_page.py). */
import { northholdClient } from "../../src/northhold";
import { northhold } from "../../src/hold/plug";
import "../../src/hold/theme.css";
import { show } from "./show";

show(northhold(northholdClient()));
