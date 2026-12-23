type Change<TAnswer> = (answer: TAnswer) => TAnswer;

export function createAnswerOrder<TAnswer>() {
  let started = 0;
  let written = 0;
  const running = new Set<Change<TAnswer>[]>();

  return {
    start() {
      const turn = ++started;
      const laterChanges: Change<TAnswer>[] = [];
      running.add(laterChanges);
      const isOutdated = () => turn < written;
      return {
        isOutdated,
        settle(answer: TAnswer): TAnswer | undefined {
          if (isOutdated()) return undefined;
          written = turn;
          return laterChanges.reduce((changed, change) => change(changed), answer);
        },
        end() {
          running.delete(laterChanges);
        },
      };
    },
    recordChange(change: Change<TAnswer>) {
      for (const laterChanges of running) laterChanges.push(change);
    },
  };
}
