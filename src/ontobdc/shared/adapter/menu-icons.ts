/** Small outline icons for the entries of the ⋯ menus: one stroke, in the color of the text. */
const outline = (paths: string): string =>
  `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** A square and a circle: draw shapes. */
export const DRAW_ICON = outline('<rect x="2.5" y="2.5" width="6" height="6"/><circle cx="10.5" cy="10.5" r="3"/>');

/** Two arrows going round: read again. */
export const REFRESH_ICON = outline('<path d="M13 8a5 5 0 1 1-1.5-3.5"/><path d="M13 2.5v3h-3"/>');

/** An arrow going down into a tray: download. */
export const DOWNLOAD_ICON = outline('<path d="M8 2.5v8M5 7.5l3 3 3-3"/><path d="M2.5 10v3h11v-3"/>');

/** An arrow going up out of a tray: send. */
export const UPLOAD_ICON = outline('<path d="M8 10.5V2.5M5 5.5l3-3 3 3"/><path d="M2.5 10v3h11v-3"/>');

/** A map pin: the place where the person is. */
export const LOCATION_ICON = outline('<path d="M8 14s4.5-4 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 10 8 14 8 14z"/><circle cx="8" cy="6.5" r="1.6"/>');

/** A camera: take a photo. */
export const CAMERA_ICON = outline('<path d="M2 5.5h2.5l1-1.5h5l1 1.5H14v7H2z"/><circle cx="8" cy="8.8" r="2.2"/>');

/** A paper clip: attach. */
export const ATTACH_ICON = outline('<path transform="scale(.667)" stroke-width="1.8" d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>');

/** A pen: rename. */
export const MOVE_ICON = outline('<path d="M2 4.5h4l1.5 1.5H14v6.5H2z"/><path d="M6 9.5h5M9.5 8l1.5 1.5L9.5 11"/>');
export const RENAME_ICON = outline('<path d="M10.5 2.5l3 3-7.5 7.5H3v-3z"/><path d="M9 4l3 3"/>');

/** A bin: delete. */
export const DELETE_ICON = outline('<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4"/><path d="M6.5 6.5v5M9.5 6.5v5"/>');

/** A window with an arrow leaving it: open. */
export const OPEN_ICON = outline('<path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5"/><path d="M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3"/>');

/** A plus: new. */
export const NEW_ICON = outline('<path d="M8 3v10M3 8h10"/>');

/** Two links of a chain: relate. */
export const RELATE_ICON = outline('<path d="M6.5 9.5l3-3"/><path d="M7 4.5l.8-.8a2.5 2.5 0 0 1 3.5 3.5l-.8.8"/><path d="M9 11.5l-.8.8a2.5 2.5 0 0 1-3.5-3.5l.8-.8"/>');

/** An arrow that turns back on itself, as the suggested replies of a chat have: a suggestion the person can send. */
export const SUGGEST_ICON = outline('<path d="M2.5 3.5v3a2 2 0 0 0 2 2H13"/><path d="M10.5 5.5 13 8l-2.5 2.5"/>');

/** An arrow leaving a sheet: export. */
export const EXPORT_ICON = outline('<path d="M9 2.5H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h5"/><path d="M7 8h7M11.5 5.5 14 8l-2.5 2.5"/>');

/** A folder with a plus: new folder. */
export const NEW_FOLDER_ICON = outline('<path d="M1.5 3.5h4.2l1.3 1.5h7.5v7.5h-13z"/><path d="M8 7.5v3.5M6.25 9.25h3.5"/>');

/** An arrow going in through a door: log in. */
export const LOGIN_ICON = outline('<path d="M6.5 2.5h6a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-6"/><path d="M2.5 8h7M7 5.5 9.5 8 7 10.5"/>');
