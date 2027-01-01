/** Labyrinth's page with the interface of all cities. Its server: server/labyrinth_page.py */
import { labyrinthClient } from "../../src/labyrinth";
import { labyrinth } from "../../src/laby/plug";
import "../../src/laby/theme.css";
import { show } from "./show";

show(labyrinth(labyrinthClient()));
