export const githubRepositoryCoords = (fullName: string) => {
  const slash = fullName.indexOf('/');
  return { owner: fullName.slice(0, slash), repository: fullName.slice(slash + 1) };
};
