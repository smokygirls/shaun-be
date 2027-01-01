"use strict";

const storageKey = "shaun-be.study-plan.v1";
const scale = [
  [9.5, 10, "A+", 4], [8.5, 9.4, "A", 4], [8, 8.4, "B+", 3.5],
  [7, 7.9, "B", 3], [6.5, 6.9, "C+", 2.5], [5.5, 6.4, "C", 2],
  [5, 5.4, "D+", 1.5], [4, 4.9, "D", 1], [0, 3.9, "F", 0],
];
const periods = [
  ["06:00", "06:50"], ["07:00", "07:50"], ["08:00", "08:50"],
  ["09:00", "09:50"], ["10:00", "10:50"], ["11:00", "11:50"],
  ["12:00", "12:50"], ["13:00", "13:50"], ["14:00", "14:50"],
  ["15:00", "15:50"], ["16:00", "16:50"], ["17:00", "17:50"],
  ["18:00", "18:50"], ["18:50", "19:40"], ["19:40", "20:30"],
  ["20:30", "21:20"], ["21:20", "22:10"],
];
const dayLabels = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];
const get = id => document.getElementById(id);
const dialog = get("course-dialog");
const form = get("course-form");
const fields = form.elements;
const termFilter = get("term-filter");
const search = get("search");
const meetings = get("meetings");
if (!get("score-feedback")) {
  const message = element("p");
  message.id = "score-feedback";
  message.setAttribute("role", "status");
  get("terms").before(message);
}
let editingId = null;
let courses = loadCourses();

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function loadCourses() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(saved)) throw new Error("Invalid courses");
    return saved;
  } catch {
    get("storage").textContent = "Không đọc được dữ liệu đã lưu trên trình duyệt này.";
    return [];
  }
}

function persist(next, errorId = "form-error", refresh = render) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    get("storage").textContent = "Trình duyệt chưa lưu được thay đổi.";
    get(errorId).textContent = "Chưa lưu được. Hãy kiểm tra quyền lưu dữ liệu của trình duyệt và thử lại.";
    return false;
  }
  get("storage").textContent = "Dữ liệu lưu trên trình duyệt này.";
  courses = next;
  refresh?.();
  return true;
}

function grade(score) {
  return scale.find(([minimum]) => score >= minimum);
}

function bestAttempts(rows) {
  const best = new Map();
  for (const row of rows) {
    if (row.score === null && row.result !== "pass") continue;
    const previous = best.get(row.code);
    const rank = course => course.result === "pass" ? 3.95 : course.score;
    if (!previous || rank(row) > rank(previous)) best.set(row.code, row);
  }
  return Array.from(best.values());
}

function calculate(rows) {
  let credits = 0;
  let points4 = 0;
  let points10 = 0;
  let earned = 0;
  for (const row of rows) {
    if (row.result === "pass") {
      earned += row.credits;
    } else if (row.score !== null) {
      credits += row.credits;
      points10 += row.score * row.credits;
      points4 += grade(row.score)[3] * row.credits;
      if (row.score >= 4) earned += row.credits;
    }
  }
  return { gpa4: credits ? points4 / credits : null, gpa10: credits ? points10 / credits : null, earned };
}

const format = (value, digits) => value === null ? "—" : value.toFixed(digits);
const termName = term => /^\d+$/.test(term) ? `Học kỳ ${term}` : term;
const normalize = value => value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d");
const termSort = (a, b) => a.localeCompare(b, "vi", { numeric: true });

function renderCourseGrade(course, courseMeta, result, points) {
  const extra = course.included ? course.code : `${course.code} · ngoài tích lũy`;
  courseMeta.replaceChildren(element("small", extra, "course-code"));
  if (course.result === "pass") {
    courseMeta.append(element("span", "✓ Miễn học / Đạt", "pass-stamp pass-stamp-credit"));
  } else if (course.score !== null && course.score >= 4) {
    const stamp = element("span", undefined, "pass-stamp pass-stamp-mickey");
    const mouse = element("i", undefined, "mouse");
    mouse.setAttribute("aria-hidden", "true");
    stamp.title = "Mickey khen m qua môn!";
    stamp.append(mouse, "Giỏi lắm!");
    courseMeta.append(stamp);
  }
  const converted = course.score === null ? null : grade(course.score);
  const letter = course.result === "pass" ? "PASS" : converted?.[2] ?? "—";
  result.replaceChildren(element("span", letter, letter === "F" ? "badge fail" : letter === "PASS" ? "badge pass" : "badge"));
  points.textContent = format(converted?.[3] ?? null, 1);
}

function editScore(course, onSaved) {
  const input = element("input", undefined, "inline-score");
  const feedback = get("score-feedback");
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.maxLength = 5;
  input.placeholder = "—";
  input.setAttribute("aria-label", `Điểm hệ 10 của ${course.title}`);
  input.value = course.score?.toFixed(1) ?? "";
  input.addEventListener("focus", () => input.select());
  input.addEventListener("input", () => {
    if (input.hasAttribute("aria-invalid")) feedback.textContent = "";
    input.removeAttribute("aria-invalid");
  });
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      input.value = courses.find(item => item.id === course.id)?.score?.toFixed(1) ?? "";
      event.preventDefault();
      input.blur();
    } else if (event.key === "Enter") {
      event.preventDefault();
      input.blur();
    }
  });
  input.addEventListener("blur", () => {
    const current = courses.find(item => item.id === course.id);
    if (!current || current.result === "pass") return;
    feedback.textContent = "";
    const value = input.value.trim();
    const score = value ? Number(value.replace(",", ".")) : null;
    if (score !== null && (!/^\d{1,2}([.,]\d)?$/.test(value) || score > 10)) {
      input.setAttribute("aria-invalid", "true");
      feedback.textContent = `${course.title}: nhập điểm từ 0 đến 10, tối đa một chữ số thập phân.`;
      return;
    }
    const updated = { ...current, score };
    if (score !== current.score) {
      const next = courses.map(item => item.id === current.id ? updated : item);
      if (!persist(next, "score-feedback", () => onSaved(updated))) return;
    }
    input.removeAttribute("aria-invalid");
    input.value = score?.toFixed(1) ?? "";
  });
  return input;
}

function courseRow(course, updateTerm) {
  const row = element("tr");
  const name = element("td", course.title);
  const courseMeta = element("div", undefined, "course-meta");
  name.append(courseMeta);
  const status = element("td");
  const check = element("input");
  check.type = "checkbox";
  check.checked = course.done;
  check.setAttribute("aria-label", `Hoàn thành ${course.title}`);
  check.addEventListener("change", () => {
    const next = courses.map(item => item.id === course.id ? { ...item, done: check.checked } : item);
    if (!persist(next, "score-feedback", null)) {
      check.checked = !check.checked;
      return;
    }
  });
  status.append(check);
  const result = element("td");
  const points = element("td");
  renderCourseGrade(course, courseMeta, result, points);
  const scoreCell = element("td", undefined, "course-score");
  if (course.result === "pass") {
    scoreCell.textContent = "—";
  } else {
    scoreCell.append(editScore(course, updated => {
      renderCourseGrade(updated, courseMeta, result, points);
      updateTerm();
      renderTotals();
    }));
  }
  const editCell = element("td");
  const edit = element("button", "Sửa", "secondary");
  edit.type = "button";
  edit.setAttribute("aria-label", `Sửa ${course.title}`);
  edit.addEventListener("click", () => openEditor(courses.find(item => item.id === course.id)));
  editCell.append(edit);
  row.append(name, element("td", course.credits), status, scoreCell, result, points, editCell);
  return row;
}

function renderTerm(term, rows, title = termName(term)) {
  const section = element("section", undefined, "term");
  const heading = element("div", undefined, "term-head");
  const summary = element("span");
  function updateTerm() {
    const allRows = courses.filter(course => course.term === term);
    const termGpa = calculate(allRows);
    const termCredits = allRows.reduce((sum, course) => sum + course.credits, 0);
    summary.textContent = `${termCredits} TC · GPA kỳ ${format(termGpa.gpa4, 1)} · Hệ 10 ${format(termGpa.gpa10, 2)}`;
  }
  updateTerm();
  heading.append(element("h4", title), summary);
  const scroll = element("div", undefined, "table-scroll");
  const table = element("table", undefined, "course-table");
  table.setAttribute("aria-label", title);
  const header = table.createTHead().insertRow();
  for (const label of ["Môn học", "TC", "Xong", "Điểm", "Chữ", "Hệ 4", "Sửa"]) {
    const cell = element("th", label);
    cell.scope = "col";
    header.append(cell);
  }
  table.createTBody().append(...rows.map(course => courseRow(course, updateTerm)));
  scroll.append(table);
  section.append(heading, scroll);
  return section;
}

function renderSchedule(rows) {
  const board = get("schedule");
  board.replaceChildren();
  const schedule = rows.flatMap(course => course.meetings.map(meeting => ({ ...meeting, course })));
  schedule.sort((a, b) => a.day - b.day || a.start - b.start);
  if (schedule.length === 0) {
    board.append(element("p", "Chưa có lịch. Thêm buổi học khi tạo hoặc sửa môn.", "muted"));
    return;
  }
  if (!termFilter.value) board.append(element("p", "Chọn học kỳ ở bảng học phần để lọc lịch.", "muted"));
  const groups = new Map();
  for (const meeting of schedule) {
    if (!groups.has(meeting.day)) {
      const day = element("div", undefined, "day");
      day.append(element("h3", dayLabels[meeting.day - 2]));
      groups.set(meeting.day, day);
      board.append(day);
    }
    const card = element("div", undefined, "session");
    const range = `${periods[meeting.start - 1][0]}–${periods[meeting.end - 1][1]}`;
    const span = meeting.start === meeting.end ? meeting.start : `${meeting.start}–${meeting.end}`;
    const details = [range, `Tiết ${span}`, meeting.room, termFilter.value ? "" : termName(meeting.course.term)];
    card.append(element("strong", meeting.course.title), element("span", details.filter(Boolean).join(" · ")));
    groups.get(meeting.day).append(card);
  }
}

function renderTotals() {
  const total = calculate(bestAttempts(courses.filter(course => course.included)));
  get("gpa4").textContent = format(total.gpa4, 1);
  get("gpa10").textContent = format(total.gpa10, 2);
  get("earned").textContent = total.earned;
  get("progress").value = total.earned;
}

function render() {
  renderTotals();
  get("score-feedback").textContent = "";
  const terms = [...new Set(courses.map(course => course.term))].sort(termSort);
  const selected = termFilter.value;
  termFilter.replaceChildren(new Option("Tất cả học kỳ", ""), ...terms.map(term => new Option(termName(term), term)));
  termFilter.value = terms.includes(selected) ? selected : "";
  get("term-options").replaceChildren(...terms.map(term => new Option(term)));
  const termRows = courses.filter(course => !termFilter.value || course.term === termFilter.value);
  const query = normalize(search.value.trim());
  const visibleRows = termRows.filter(course => normalize(`${course.code} ${course.title}`).includes(query));
  get("course-count").textContent = `${visibleRows.length} môn · ${visibleRows.reduce((sum, course) => sum + course.credits, 0)} tín chỉ`;
  const termList = get("terms");
  termList.replaceChildren();
  if (!visibleRows.length) {
    termList.append(element("p", courses.length ? "Không tìm thấy môn phù hợp." : "Kế hoạch còn trống. Bấm Thêm môn để bắt đầu.", "empty"));
  }
  const years = new Map();
  for (const term of terms) {
    const rows = visibleRows.filter(course => course.term === term);
    if (rows.length === 0) continue;
    const match = /^(\d{2})([123])$/.exec(term);
    const isSummer = match?.[2] === "3";
    const title = isSummer ? `Học kỳ phụ ${term}` : termName(term);
    const section = renderTerm(term, rows, title);
    if (!match || termFilter.value) {
      termList.append(section);
      continue;
    }
    const year = 2000 + Number(match[1]);
    if (!years.has(year)) {
      const group = element("section", undefined, "academic-year");
      const grid = element("div", undefined, "semester-grid");
      const first = element("div", undefined, "semester-column");
      const second = element("div", undefined, "semester-column");
      grid.append(first, second);
      group.append(element("h3", `Năm học ${year}–${year + 1}`), grid);
      termList.append(group);
      years.set(year, { first, second });
    }
    const { first, second } = years.get(year);
    (match[2] === "1" ? first : second).append(section);
  }
  renderSchedule(termRows);
}

function addMeeting(meeting = { day: 2, start: 2, end: 4, room: "" }) {
  const row = get("meeting-template").content.firstElementChild.cloneNode(true);
  const day = row.querySelector('[name="day"]');
  const start = row.querySelector('[name="start"]');
  const end = row.querySelector('[name="end"]');
  const room = row.querySelector('[name="room"]');
  for (let i = 1; i <= periods.length; i++) {
    start.add(new Option(i, i));
    end.add(new Option(i, i));
  }
  day.value = meeting.day;
  start.value = meeting.start;
  end.value = meeting.end;
  room.value = meeting.room;
  row.querySelector(".remove-meeting").addEventListener("click", () => {
    row.remove();
    get("add-meeting").focus();
  });
  meetings.append(row);
  return day;
}

function updateScoreInput() {
  fields.score.disabled = fields.result.value === "pass";
}

function openEditor(course) {
  editingId = course?.id ?? null;
  form.reset();
  meetings.replaceChildren();
  get("form-error").textContent = "";
  get("dialog-title").textContent = course ? "Sửa môn" : "Thêm môn";
  get("remove-course").hidden = !course;
  get("remove-course").textContent = "Xóa môn";
  fields.term.value = course?.term ?? termFilter.value;
  if (course) {
    for (const key of ["title", "code", "credits", "result", "score"]) fields[key].value = course[key] ?? "";
    fields.done.checked = course.done;
    fields.included.checked = course.included;
    course.meetings.forEach(addMeeting);
  }
  updateScoreInput();
  dialog.showModal();
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const title = fields.title.value.trim();
  const code = fields.code.value.trim().toUpperCase();
  const term = fields.term.value.trim();
  if (!title || !code || !term) {
    get("form-error").textContent = "Nhập đủ tên môn, mã môn và học kỳ.";
    return;
  }
  const scheduled = Array.from(meetings.children, row => {
    const value = name => row.querySelector(`[name="${name}"]`).value;
    return { day: Number(value("day")), start: Number(value("start")), end: Number(value("end")), room: value("room").trim() };
  });
  if (scheduled.some(slot => slot.end < slot.start)) {
    get("form-error").textContent = "Tiết kết thúc phải bằng hoặc sau tiết bắt đầu.";
    return;
  }
  const result = fields.result.value;
  const score = result === "pass" || fields.score.value === "" ? null : fields.score.valueAsNumber;
  const course = {
    id: editingId ?? crypto.randomUUID(), title, code, term, result, score,
    credits: fields.credits.valueAsNumber, done: fields.done.checked, included: fields.included.checked, meetings: scheduled,
  };
  const next = editingId ? courses.map(item => item.id === editingId ? course : item) : [...courses, course];
  if (persist(next)) dialog.close();
});

get("add-course").addEventListener("click", () => openEditor());
get("add-meeting").addEventListener("click", () => addMeeting().focus());
get("cancel").addEventListener("click", () => dialog.close());
get("close-dialog").addEventListener("click", () => dialog.close());
get("remove-course").addEventListener("click", event => {
  if (event.currentTarget.textContent === "Xóa môn") {
    event.currentTarget.textContent = "Xác nhận xóa môn";
    return;
  }
  if (persist(courses.filter(course => course.id !== editingId))) dialog.close();
});
fields.result.addEventListener("change", updateScoreInput);
termFilter.addEventListener("change", render);
search.addEventListener("input", render);
window.addEventListener("storage", event => {
  if (event.key !== storageKey || dialog.open) return;
  courses = loadCourses();
  render();
});

function fillReference(id, rows) {
  for (const values of rows) {
    const row = element("tr");
    row.append(...values.map(value => element("td", value)));
    get(id).append(row);
  }
}
fillReference("grade-scale", scale.map(([min, max, letter, points]) => [`${min.toFixed(1)}–${max.toFixed(1)}`, letter, points.toFixed(1)]));
fillReference("periods", periods.map(([start, end], index) => [index + 1, `${start}–${end}`]));
render();

const importDialog = get("import-dialog");
get("open-import").addEventListener("click", () => {
  get("import-form").reset();
  get("import-error").textContent = "";
  importDialog.showModal();
});
get("cancel-import").addEventListener("click", () => importDialog.close());
get("import-form").addEventListener("submit", event => {
  event.preventDefault();
  const error = get("import-error");
  error.textContent = "";
  const existing = new Set(courses.map(course => JSON.stringify([course.term, course.code])));
  const additions = [];
  const lines = get("import-data").value.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const columns = line.split("\t").map(value => value.trim());
    const [term, rawCode, creditText, gradeText, title] = columns;
    if (columns.length !== 5 || !term || !rawCode || !title || !/^\d{1,2}$/.test(creditText)
      || term.length > 32 || rawCode.length > 24 || title.length > 120 || Number(creditText) > 30) {
      error.textContent = `Dòng ${index + 1} cần đủ 5 cột theo mẫu.`;
      return;
    }
    const pass = gradeText.toUpperCase() === "PASS";
    const score = !gradeText || pass ? null : Number(gradeText.replace(",", "."));
    if (score !== null && (!/^\d{1,2}([.,]\d)?$/.test(gradeText) || score > 10)) {
      error.textContent = `Điểm ở dòng ${index + 1} phải từ 0 đến 10 và có tối đa một chữ số thập phân.`;
      return;
    }
    const code = rawCode.toUpperCase();
    const key = JSON.stringify([term, code]);
    if (!existing.has(key)) {
      additions.push({
        id: crypto.randomUUID(), title, code, term, result: pass ? "pass" : "graded", score,
        credits: Number(creditText), done: pass || score !== null, included: true, meetings: [],
      });
      existing.add(key);
    }
  }
  if (!additions.length) {
    error.textContent = "Chưa có môn mới để thêm.";
    return;
  }
  if (persist([...courses, ...additions], "import-error")) {
    get("import-form").reset();
    importDialog.close();
  }
});
