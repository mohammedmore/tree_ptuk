import type { GeneratedScheduleCourse } from "./types";

export class ScheduleDiversifier {
  public selectDiverseSchedules(
    schedules: GeneratedScheduleCourse[][],
    maxResults = 20,
    minDifferenceRatio = 0.35,
  ): GeneratedScheduleCourse[][] {
    if (schedules.length <= 1) return schedules;

    const selected: GeneratedScheduleCourse[][] = [];
    const pool = [...schedules];

    const first = pool.shift();
    if (first) {
      selected.push(first);
    }

    while (pool.length > 0 && selected.length < maxResults) {
      let bestIdx = -1;
      let highestMinDist = -1;

      for (let i = 0; i < pool.length; i++) {
        const candidate = pool[i];
        if (!candidate) continue;
        let minDistToSelected = 1.0;

        for (const existing of selected) {
          let matchingSections = 0;
          const totalCourses = Math.max(candidate.length, existing.length);

          for (const candItem of candidate) {
            const match = existing.find(
              (exItem) => exItem.courseCode === candItem.courseCode,
            );
            if (match && match.section.sec === candItem.section.sec) {
              matchingSections++;
            }
          }

          const distance =
            totalCourses > 0
              ? (totalCourses - matchingSections) / totalCourses
              : 1.0;
          if (distance < minDistToSelected) {
            minDistToSelected = distance;
          }
        }

        if (minDistToSelected > highestMinDist) {
          highestMinDist = minDistToSelected;
          bestIdx = i;
        }
      }

      if (bestIdx !== -1 && highestMinDist >= minDifferenceRatio) {
        const picked = pool.splice(bestIdx, 1)[0];
        if (picked) selected.push(picked);
      } else {
        const nextBest = pool.shift();
        if (nextBest) selected.push(nextBest);
      }
    }

    return selected;
  }
}
