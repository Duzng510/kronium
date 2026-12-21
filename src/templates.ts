import type { ScheduleItem } from "./types";

export type TemplateId = "student" | "worker";

/**
 * `id` and `slotNumber` are absent from the type on purpose: template rows cannot carry an identifier, so
 * they cannot claim a slot that belongs to the user. `appendItems` is the only mint of both.
 */
export type TemplateRow = Omit<ScheduleItem, "id" | "slotNumber">;

export interface ScheduleTemplate {
  id: TemplateId;
  /** UI copy. */
  label: string;
  /** One line under the label, UI copy. */
  summary: string;
  items: readonly TemplateRow[];
}

export const TEMPLATES: readonly ScheduleTemplate[] = [
  {
    id: "student",
    label: "Sinh viên",
    summary: "Lên lớp ban ngày, học thêm và thể dục buổi tối.",
    items: [
      {
        title: "Lên lớp",
        daysOfWeek: [1, 2, 3, 4, 5],
        startTime: "07:30",
        endTime: "11:00",
        remindBeforeMinutes: 15,
        note: "Xem lại bài cũ trước khi tới lớp.",
        enabled: true,
        colorId: 0,
        group: "Chính quy",
      },
      {
        title: "Tự học ở thư viện",
        daysOfWeek: [2, 4],
        startTime: "13:00",
        endTime: "15:00",
        remindBeforeMinutes: 10,
        note: "",
        enabled: true,
        colorId: 1,
        group: "Học thêm",
      },
      {
        title: "Học nhóm",
        daysOfWeek: [3],
        startTime: "19:00",
        endTime: "20:30",
        remindBeforeMinutes: 10,
        note: "",
        enabled: true,
        colorId: 4,
        group: "Học nhóm",
      },
      {
        title: "Tập thể dục",
        daysOfWeek: [5],
        startTime: "17:00",
        endTime: "18:00",
        remindBeforeMinutes: 30,
        note: "",
        enabled: true,
        colorId: 2,
        group: "Thể dục",
      },
      {
        title: "Ôn thi",
        daysOfWeek: [6],
        startTime: "09:00",
        endTime: "11:00",
        remindBeforeMinutes: 10,
        note: "",
        enabled: true,
        colorId: 5,
        group: "Ôn thi",
      },
    ],
  },
  {
    id: "worker",
    label: "Người đi làm",
    summary: "Ca văn phòng sáng chiều, học thêm tối T3 và T5.",
    items: [
      {
        title: "Vào ca sáng",
        daysOfWeek: [1, 2, 3, 4, 5],
        startTime: "08:00",
        endTime: "12:00",
        remindBeforeMinutes: 20,
        note: "",
        enabled: true,
        colorId: 0,
        group: "Công ty",
      },
      {
        title: "Nghỉ trưa",
        daysOfWeek: [1, 2, 3, 4, 5],
        startTime: "12:00",
        endTime: "13:00",
        remindBeforeMinutes: 0,
        note: "Ăn trưa và rời khỏi màn hình.",
        enabled: true,
        colorId: 3,
        group: "Cá nhân",
      },
      {
        title: "Làm buổi chiều",
        daysOfWeek: [1, 2, 3, 4, 5],
        startTime: "13:00",
        endTime: "17:00",
        remindBeforeMinutes: 15,
        note: "",
        enabled: true,
        colorId: 0,
        group: "Công ty",
      },
      {
        title: "Học thêm buổi tối",
        daysOfWeek: [3, 5],
        startTime: "19:30",
        endTime: "21:00",
        remindBeforeMinutes: 10,
        note: "",
        enabled: true,
        colorId: 1,
        group: "Học thêm",
      },
      {
        title: "Đi chợ và nấu ăn",
        daysOfWeek: [6],
        startTime: "08:00",
        endTime: "09:30",
        remindBeforeMinutes: 15,
        note: "",
        enabled: true,
        colorId: 6,
        group: "Gia đình",
      },
    ],
  },
];

export function templateById(id: TemplateId): ScheduleTemplate {
  const found = TEMPLATES.find((template) => template.id === id);
  if (!found) throw new Error(`Unknown template id: ${id}`);
  return found;
}
