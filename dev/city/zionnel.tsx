import { zionClient } from "../../src/zion/client";
import { zionnel } from "../../src/zion/plug";
import "../../src/zion/theme.css";
import { show } from "./show";

show(zionnel(zionClient()));
