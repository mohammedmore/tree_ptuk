import { useState, useEffect, useRef } from "react";
import type React from "react";
import type { ScheduleEntry } from "../../data";
import {
  getSemesterDrafts,
  createSemesterDraft,
  duplicateSemesterDraft,
  renameSemesterDraft,
  deleteSemesterDraft,
  getActiveDraftId,
  setActiveDraftId,
  updateDraftSchedule,
  type ScheduleDraft,
} from "../../core/scheduleDrafts";

interface UseWeeklyScheduleDraftsParams {
  selectedSemester: string;
  currentSchedule: Record<string, ScheduleEntry>;
  weeklySchedule: Record<string, Record<string, ScheduleEntry>>;
  setWeeklySchedule: React.Dispatch<
    React.SetStateAction<Record<string, Record<string, ScheduleEntry>>>
  >;
}

export function useWeeklyScheduleDrafts({
  selectedSemester,
  currentSchedule,
  weeklySchedule,
  setWeeklySchedule,
}: UseWeeklyScheduleDraftsParams) {
  const [drafts, setDrafts] = useState<ScheduleDraft[]>(() =>
    getSemesterDrafts(selectedSemester, weeklySchedule[selectedSemester]),
  );
  const [activeDraftId, setActiveDraftIdState] = useState<string>(
    () =>
      getActiveDraftId(selectedSemester) || drafts[0]?.id || "draft-primary",
  );

  const weeklyScheduleRef = useRef(weeklySchedule);
  useEffect(() => {
    weeklyScheduleRef.current = weeklySchedule;
  }, [weeklySchedule]);

  useEffect(() => {
    const loaded = getSemesterDrafts(
      selectedSemester,
      weeklyScheduleRef.current[selectedSemester],
    );
    setDrafts(loaded);
    const currentActive =
      getActiveDraftId(selectedSemester) || loaded[0]?.id || "draft-primary";
    setActiveDraftIdState(currentActive);
  }, [selectedSemester]);

  useEffect(() => {
    if (activeDraftId && currentSchedule) {
      updateDraftSchedule(selectedSemester, activeDraftId, currentSchedule);
      setDrafts(getSemesterDrafts(selectedSemester));
    }
  }, [currentSchedule, activeDraftId, selectedSemester]);

  const handleSelectDraft = (draftId: string) => {
    if (draftId === activeDraftId) return;
    updateDraftSchedule(selectedSemester, activeDraftId, currentSchedule);
    const target = drafts.find((d) => d.id === draftId);
    if (!target) return;
    setActiveDraftId(selectedSemester, draftId);
    setActiveDraftIdState(draftId);
    setWeeklySchedule((prev) => ({
      ...prev,
      [selectedSemester]: target.schedule || {},
    }));
  };

  const handleCreateNewDraft = () => {
    updateDraftSchedule(selectedSemester, activeDraftId, currentSchedule);
    const newDraft = createSemesterDraft(
      selectedSemester,
      `مسودة ${drafts.length + 1}`,
      {},
    );
    const updated = getSemesterDrafts(selectedSemester);
    setDrafts(updated);
    setActiveDraftIdState(newDraft.id);
    setWeeklySchedule((prev) => ({
      ...prev,
      [selectedSemester]: {},
    }));
  };

  const handleDuplicateDraft = (draftId: string) => {
    updateDraftSchedule(selectedSemester, activeDraftId, currentSchedule);
    const duplicate = duplicateSemesterDraft(selectedSemester, draftId);
    if (!duplicate) return;
    const updated = getSemesterDrafts(selectedSemester);
    setDrafts(updated);
    setActiveDraftIdState(duplicate.id);
    setWeeklySchedule((prev) => ({
      ...prev,
      [selectedSemester]: duplicate.schedule || {},
    }));
  };

  const handleDeleteDraft = (draftId: string) => {
    const { updatedDrafts, newActiveId } = deleteSemesterDraft(
      selectedSemester,
      draftId,
    );
    setDrafts(updatedDrafts);
    setActiveDraftIdState(newActiveId);
    const nextActive = updatedDrafts.find((d) => d.id === newActiveId);
    setWeeklySchedule((prev) => ({
      ...prev,
      [selectedSemester]: nextActive?.schedule || {},
    }));
  };

  const handleRenameDraft = (draftId: string, newName: string) => {
    const updated = renameSemesterDraft(selectedSemester, draftId, newName);
    setDrafts(updated);
  };

  return {
    drafts,
    activeDraftId,
    handleSelectDraft,
    handleCreateNewDraft,
    handleDuplicateDraft,
    handleDeleteDraft,
    handleRenameDraft,
  };
}
