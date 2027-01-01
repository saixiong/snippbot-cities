/** The page of one city: nothing but the interface of all cities and that city's plug. */
import { createRoot } from "react-dom/client";
import { CityView, type CityHandle, type CityPlug } from "../../src/city";
import "../../src/city/city.css";

declare global {
  interface Window {
    /** for checks: the city's drawing, and what is open in it */
    city: CityHandle | null;
    plug: CityPlug<never, never>;
  }
}
export function show<S, I>(city: CityPlug<S, I>) {
  window.plug = city as never;
  createRoot(document.getElementById("root")!).render(
    <CityView city={city} onScene={(h) => (window.city = h)} />,
  );
}
