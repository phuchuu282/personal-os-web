const labels: Record<string, string> = {
  task: "công việc",
  project: "dự án",
  event: "sự kiện",
  note: "ghi chú",
  Todo: "Cần làm",
  "In Progress": "Đang làm",
  Done: "Hoàn thành",
  Active: "Đang thực hiện",
  Paused: "Tạm dừng",
  Completed: "Đã hoàn thành",
  Archived: "Đã lưu trữ",
  Low: "Thấp",
  Medium: "Trung bình",
  High: "Cao",
};
export const vi = (key: string) => labels[key] ?? key;
export const fold = (s: string) =>
  s
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
