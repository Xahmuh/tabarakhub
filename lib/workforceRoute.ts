const workforceRoute = /^\/hr\/workforce(?:\/([^/]+))?\/?$/;

export const workforceDirectoryPath = '/hr/workforce';

export const matchWorkforceRoute = (pathname: string) => workforceRoute.exec(pathname);

export const workforceProfilePath = (id: string) =>
  `${workforceDirectoryPath}/${encodeURIComponent(id)}`;
