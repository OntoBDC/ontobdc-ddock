/** The states of the opening of a container of the server. Only states worth going on from. */
export const RemoteContainerOpeningState = {
  UNDEFINED: 'undefined',
  TEMPORARY_FOLDER_AVAILABLE: 'temporary_folder_available',
  REMOTE_CONTAINER_ORIGIN_DEFINED: 'remote_container_origin_defined',
  REMOTE_CONTAINER_OPENED: 'remote_container_opened',
} as const;

export type RemoteContainerOpeningStateValue = (typeof RemoteContainerOpeningState)[keyof typeof RemoteContainerOpeningState];
