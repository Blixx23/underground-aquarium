/**
 * Species people mostly find by a different name than the one on our page.
 * Search Console (Dec 2026) showed these pages on page 1 for these names with
 * almost no clicks, because the name they typed wasn't in the title.
 * `name` leads the description; the page itself keeps its usual name.
 */
export const SEARCH_NAMES: Record<string, { title: string; name?: string }> = {
  "keyhole-cichlid": { title: "Keyhole Cichlid Care: Size, Tank Mates & Lifespan" },
  "rainbow-shark": { title: "Rainbow Shark Care: Size, Tank Mates & Lifespan" },
  "demasoni-cichlid": { title: "Chindongo Demasoni (Demasoni Cichlid) Care Guide", name: "Chindongo demasoni" },
  "celestial-eye-goldfish": { title: "Stargazer Goldfish (Celestial Eye Goldfish) Care Guide", name: "Stargazer goldfish" },
  "african-butterfly-fish": { title: "Freshwater Butterflyfish (African Butterfly Fish) Care", name: "Freshwater butterflyfish" },
  "red-devil-cichlid": { title: "Amphilophus Labiatus (Red Devil Cichlid) Care & Size", name: "Amphilophus labiatus" },
  "golden-wonder-killifish": { title: "Striped Panchax (Golden Wonder Killifish) Care Guide", name: "Striped panchax" },
};
