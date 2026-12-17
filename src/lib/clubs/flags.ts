/**
 * The club directory's on/off switch, in a file with no server code so the menu can read it too.
 * Until it's true, only admins can see the directory; it's noindex and out of the sitemap.
 * Flip to true when Chris says we're public.
 */
export const CLUB_DIRECTORY_PUBLIC = false;

/** Where the menu sends people: "Near me" starts right away (and skips an old saved redirect). */
export const CLUBS_NEAR_ME_PATH = "/clubs?near=1";
