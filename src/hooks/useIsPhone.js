import { useEffect, useState } from "react";

// One definition of "phone" for the whole app: anything narrower than the
// tablet tier (768px), matching the CSS breakpoints in index.css.
const QUERY = "(max-width: 767px), (max-height: 500px) and (pointer: coarse)";

export default function useIsPhone() {
  const [isPhone, setIsPhone] = useState(
    () => typeof window !== "undefined" && window.matchMedia(QUERY).matches
  );

  useEffect(() => {
    const mql = window.matchMedia(QUERY);
    const update = (event) => setIsPhone(event.matches);
    setIsPhone(mql.matches);
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  return isPhone;
}