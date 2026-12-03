"use strict";

const packRoot = new URL("./lessons/", document.baseURI);
const storageKey = "courseware-review-desk:progress:v1";
const coursesNav = document.querySelector("#courses");
const chapterNav = document.querySelector("#chapter-nav");
const railProgress = document.querySelector("#rail-progress");
const toolbar = document.querySelector("#toolbar");
const view = document.querySelector("#view");
const notice = document.querySelector("#storage-message");
const dialog = document.querySelector("#image-dialog");
const assets = new Map();
const courseIcons = { network: "网", "iot-control": "控", rfid: "射" };
const noteTabs = [["概念", "核心知识点"], ["做法", "公式或过程演示"], ["例题", "典型例题"], ["易错", "易错点与边界"], ["全文", null]];

let courses = [];
let records = {};
let quiz = null;
let navigation = 0;
let storageAvailable = true;

function node(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== null && value !== false && value !== undefined) element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat().filter(child => child !== null && child !== undefined));
  return element;
}

function link(label, href, className = "button", active = false) {
  return node("a", { href, class: className, "aria-current": active ? "page" : null }, label);
}

function action(label, handle, className = "button") {
  const button = node("button", { type: "button", class: className }, label);
  button.addEventListener("click", handle);
  return button;
}

function href(course, chapter = null, mode = "diagram") {
  if (!chapter) return `#/${course.id}${mode === "review" ? "/review" : ""}`;
  return `#/${course.id}/${chapter.id}${mode === "diagram" ? "" : "/" + mode}`;
}

function courseAsset(file, base = packRoot) {
  const url = new URL(file, base);
  if (url.origin !== packRoot.origin || !url.pathname.startsWith(packRoot.pathname)) throw Error("课程文件路径无效。");
  return url;
}

function load(file, json = false) {
  if (!assets.has(file)) {
    assets.set(file, fetch(courseAsset(file)).then(response => {
      if (!response.ok) throw Error("暂时无法读取课程文件。");
      return json ? response.json() : response.text();
    }).catch(error => {
      assets.delete(file);
      throw error;
    }));
  }
  return assets.get(file);
}

function storageIssue() {
  storageAvailable = false;
  notice.hidden = false;
  notice.textContent = "浏览器暂时无法保存进度。关闭页面前，当前进度仍可查看。";
}

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
  if (saved && typeof saved === "object" && !Array.isArray(saved)) records = saved;
} catch (error) {
  if (error.name !== "SyntaxError") storageIssue();
}

function progress(course, chapter) {
  const saved = records[`${course.id}/${chapter.id}`];
  return { read: saved?.read === true, results: saved?.results ?? {} };
}

function save(course, chapter, value) {
  records[`${course.id}/${chapter.id}`] = value;
  if (!storageAvailable) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    storageIssue();
  }
}

function refreshProgress(course) {
  const marks = course.chapters.map(chapter => progress(course, chapter));
  const read = marks.filter(mark => mark.read).length;
  const mistakes = marks.reduce((count, mark) => count + Object.values(mark.results).filter(value => value === false).length, 0);
  railProgress.className = "rail-progress";
  railProgress.replaceChildren(
    node("span", {}, `已读 ${read} / ${marks.length} 章${mistakes ? ` · 错题 ${mistakes}` : ""}`),
    node("progress", { max: marks.length, value: read, "aria-label": "已读章节进度" })
  );
}

function siteNavigation(course, chapter, mode) {
  coursesNav.replaceChildren(node("p", { class: "nav-label" }, "课程"),
    node("ul", { class: "nav-list" }, courses.map(item => node("li", {}, link([
      node("span", { class: `course-icon ${item.id}`, "aria-hidden": "true" }, courseIcons[item.id] ?? "课"),
      item.title
    ], href(item), "nav-link", course === item)))));
  chapterNav.replaceChildren();
  if (chapter) {
    chapterNav.replaceChildren(node("p", { class: "nav-label" }, "章节"),
      node("nav", { "aria-label": "章节目录" }, node("ul", { class: "nav-list" }, course.chapters.map(item =>
        node("li", {}, link([
          node("span", { class: "chapter-index", "aria-hidden": "true" }, item.id),
          node("span", { class: "chapter-name" }, shortTitle(item))
        ], href(course, item), "nav-link", item === chapter))
      ))));
    const list = chapterNav.querySelector(".nav-list");
    const active = list.querySelector('[aria-current="page"]');
    const listBox = list.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    if (activeBox.right > listBox.right) list.scrollLeft += activeBox.right - listBox.right + 10;
  }
  refreshProgress(course);
  toolbar.replaceChildren(
    node("p", { class: "crumb" }, chapter ? `${course.title} / 第 ${Number(chapter.id)} 章` : course.title),
    node("nav", { class: "toolbar-nav", "aria-label": "当前课程" },
      link("课程首页", href(course), "button", mode === "home"),
      link("总复习", href(course, null, "review"), "button", mode.startsWith("review"))
    )
  );
}

function shortTitle(chapter) {
  return chapter.preview?.title || chapter.title;
}

function chapterLink(course, chapter, status) {
  return link([
    node("span", { class: "chapter-index" }, chapter.id),
    node("strong", {}, shortTitle(chapter)),
    status ? node("span", { class: "chapter-status" }, status) : null
  ], href(course, chapter), "chapter-link");
}

function home(course) {
  const next = course.chapters.find(chapter => !progress(course, chapter).read);
  const hero = node("section", { class: "hero", "aria-labelledby": "course-title" },
    node("div", {}, node("h1", { id: "course-title" }, course.title),
      node("p", { class: "hero-meta" }, `${course.chapters.length} 章 · ${course.chapters.length * 10} 题`),
      link(next ? (next === course.chapters[0] ? "开始学习" : "继续学习") : "查看总复习",
        next ? href(course, next) : href(course, null, "review"), "button primary")),
    course.cover ? node("img", { src: courseAsset(course.cover).href, width: 748, height: 390, alt: "" }) : null
  );
  const chapters = course.chapters.map(chapter => chapterLink(course, chapter, progress(course, chapter).read ? "已读" : ""));
  return [hero, node("h2", { class: "subheading" }, "章节"), node("div", { class: "chapter-grid" }, chapters)];
}

function chapterHeader(course, chapter, mode) {
  const saved = progress(course, chapter);
  const read = action(saved.read ? "已读" : "标记已读", () => {
    save(course, chapter, { ...progress(course, chapter), read: true });
    read.textContent = "已读";
    read.disabled = true;
    refreshProgress(course);
  });
  read.disabled = saved.read;
  return node("header", { class: "chapter-header" },
    node("h1", { class: "page-title" }, shortTitle(chapter)),
    node("div", { class: "chapter-actions" },
      node("nav", { class: "tabs", "aria-label": "章节阅读模式" },
        link("图解", href(course, chapter), "button", ["diagram", "notes"].includes(mode)),
        link("速记", href(course, chapter, "recap"), "button", ["recap", "summary"].includes(mode)),
        link("测验", href(course, chapter, "quiz"), "button", ["quiz", "mistakes"].includes(mode))
      ), read
    )
  );
}

function parseNotes(markdown) {
  const sections = [{ name: null, lines: [] }];
  let current = sections[0];
  let fenced = false;
  const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  for (const line of body.split(/\r?\n/)) {
    if (line.startsWith("~~~") || /^\x60{3}/.test(line)) fenced = !fenced;
    if (!fenced && line.startsWith("## ")) {
      current = { name: line.slice(3), lines: [] };
      sections.push(current);
    } else if (fenced || !line.startsWith("# ")) {
      current.lines.push(line);
    }
  }
  return sections;
}

function imageLink(line) {
  return /^!\[([^\]]+)\]\(([^)]+)\)$/.exec(line);
}

function figure(match, markdownFile) {
  const [, caption, file] = match;
  const url = courseAsset(file, courseAsset(markdownFile)).href;
  const open = action("放大", () => {
    const image = dialog.querySelector("#full-image");
    image.src = url;
    image.alt = caption;
    dialog.querySelector("#image-caption").textContent = caption;
    dialog.showModal();
    dialog.querySelector(".image-scroll").scrollLeft = 0;
  }, "button zoom");
  open.setAttribute("aria-label", "放大配图");
  return node("figure", { class: "figure" }, node("img", { src: url, alt: caption, width: 1280, height: 396 }), open);
}

function diagram(course, chapter, sections) {
  const image = sections.flatMap(section => section.lines).map(imageLink).find(Boolean);
  const points = chapter.preview?.points ?? [{ title: "本章重点", text: chapter.summary }];
  return [
    image ? figure(image, chapter.markdown) : null,
    node("div", { class: "point-grid" }, points.map(point =>
      node("section", { class: "point" }, node("h2", {}, point.title), node("p", {}, point.text)))),
    link("展开讲义", href(course, chapter, "notes"))
  ];
}

function recap(course, chapter) {
  const summaryLink = link("展开详细总结", href(course, chapter, "summary"));
  if (!chapter.preview) return [summaryLink];
  const { steps, question, answer } = chapter.preview;
  return [
    node("h2", { class: "subheading" }, "三步做题"),
    node("div", { class: "point-grid" }, steps.map((step, index) => node("div", { class: "point" },
      node("h2", { class: "step-label", "aria-label": `第 ${index + 1} 步` }, `0${index + 1}`), node("p", {}, step)))),
    node("section", { class: "check" }, node("h2", {}, question),
      node("details", {}, node("summary", {}, "看答案"), node("p", {}, answer))),
    summaryLink
  ];
}

function prose(value) {
  return value.replace(/\*\*|\x60/g, "");
}

function sectionContent(sections, file) {
  const article = node("article", { class: "reading" });
  for (const section of sections) {
    if (section.name) article.append(node("h2", {}, section.name));
    let list = null;
    let code = null;
    for (const line of section.lines) {
      if (/^(?:~~~|\x60{3})/.test(line)) {
        if (code) {
          article.append(node("pre", {}, code.join("\n")));
          code = null;
        } else { code = []; }
        list = null;
        continue;
      }
      if (code) { code.push(line); continue; }
      if (!line.trim()) { list = null; continue; }
      const item = /^(?:(-)|\d+\.) (.+)$/.exec(line);
      if (item) {
        const type = item[1] ? "ul" : "ol";
        if (list?.localName !== type) {
          list = node(type);
          article.append(list);
        }
        list.append(node("li", {}, prose(item[2])));
        continue;
      }
      list = null;
      const image = imageLink(line);
      if (image) article.append(figure(image, file));
      else if (line.startsWith("### ")) article.append(node("h3", {}, prose(line.slice(4))));
      else if (line.startsWith("> ")) article.append(node("blockquote", {}, prose(line.slice(2))));
      else article.append(node("p", {}, prose(line)));
    }
    if (code) article.append(node("pre", {}, code.join("\n")));
  }
  return article;
}

function notes(chapter, sections) {
  const container = node("section");
  const toc = node("nav", { class: "section-nav", "aria-label": "讲义小节" });
  const body = node("div");
  const tabs = noteTabs.filter(([, heading]) => !heading || sections.some(section => section.name === heading));
  function select(index) {
    for (const [key, button] of [...toc.children].entries()) button.setAttribute("aria-pressed", String(key === index));
    const [, heading] = tabs[index];
    body.replaceChildren(sectionContent(heading ? sections.filter(section => section.name === heading) : sections, chapter.markdown));
  }
  toc.append(...tabs.map(([title], index) => action(title, () => select(index))));
  if (tabs.length > 1) container.append(toc);
  container.append(body);
  select(0);
  return container;
}

function review(course) {
  const rows = course.chapters.map(chapter => {
    const results = Object.values(progress(course, chapter).results);
    const wrong = results.filter(result => result === false).length;
    return node("li", { class: "review-row" },
      chapterLink(course, chapter, `已答 ${results.length}/10`),
      wrong ? link(`重练 ${wrong} 题`, href(course, chapter, "mistakes")) : null);
  });
  return [node("h1", { class: "page-title" }, "总复习"),
    link("复习路线", `#/${course.id}/review/guide`, "button subheading"),
    node("ul", { class: "review-list" }, rows)];
}

function quizContent(course, chapter, questions, key, mode) {
  const mistakes = mode === "mistakes";
  if (!quiz || quiz.key !== key) {
    const results = progress(course, chapter).results;
    quiz = { key, items: mistakes ? questions.filter(question => results[question.id] === false) : questions,
      index: 0, selected: -1, answered: false, correct: 0 };
  }
  const state = quiz;
  const box = node("section", { class: "quiz", "aria-label": mistakes ? "错题复练" : "本章测验" });
  function paint(focus = false) {
    const size = state.items.length;
    const current = state.items[state.index];
    const title = mistakes ? "错题复练" : "本章测验";
    if (!current) {
      const result = node("h2", { tabindex: -1, class: "subheading" }, size ? `答对 ${state.correct} / ${size} 题` : "这章暂时没有待复练的题目");
      box.replaceChildren(result, node("div", { class: "form-actions" },
        size ? action("再做一次", () => {
          state.index = 0; state.selected = -1; state.answered = false; state.correct = 0;
          if (mistakes) {
            const saved = progress(course, chapter).results;
            state.items = questions.filter(question => saved[question.id] === false);
          }
          paint(true);
        }) : null,
        link("总复习", href(course, null, "review"))
      ));
      if (focus) result.focus();
      return;
    }
    const progressText = node("p", { class: "quiz-count" }, `${title} ${state.index + 1} / ${size}`);
    const meter = node("progress", { max: size, value: state.index + 1, "aria-label": "测验进度" });
    const legend = node("legend", { tabindex: -1 }, current.question);
    const options = node("fieldset", {}, legend);
    const submit = node("button", { type: "submit", class: "button primary", disabled: state.selected < 0 || state.answered }, "提交答案");
    for (const [index, option] of current.options.entries()) {
      const answer = node("input", { type: "radio", name: "answer", value: index,
        checked: state.selected === index, disabled: state.answered });
      answer.addEventListener("change", () => {
        state.selected = index;
        submit.disabled = false;
      });
      const result = index === current.answerIndex ? " correct" : index === state.selected ? " incorrect" : "";
      options.append(node("label", { class: `choice${state.answered ? result : ""}` }, answer, node("span", {}, option)));
    }
    const next = action(state.index + 1 === size ? "查看结果" : "下一题", () => {
      state.index += 1;
      state.answered = false;
      state.selected = -1;
      paint(true);
    });
    next.disabled = !state.answered;
    const correct = state.selected === current.answerIndex;
    const feedback = state.answered ? node("div", { class: `quiz-feedback${correct ? "" : " incorrect"}`, tabindex: -1 },
      node("strong", {}, correct ? "答对了" : `正确答案是 ${current.options[current.answerIndex]}`),
      node("p", {}, current.explanation)) : null;
    const form = node("form", {}, options, feedback, node("div", { class: "form-actions" }, submit, next));
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (state.selected < 0 || state.answered) return;
      const saved = progress(course, chapter);
      const isCorrect = state.selected === current.answerIndex;
      save(course, chapter, { ...saved, results: { ...saved.results, [current.id]: isCorrect } });
      if (isCorrect) state.correct += 1;
      state.answered = true;
      refreshProgress(course);
      paint(true);
    });
    box.replaceChildren(progressText, meter, form);
    if (focus) (feedback ?? legend).focus();
  }
  paint();
  return box;
}

async function navigate(userNavigation = false) {
  const id = ++navigation;
  const [courseId = "", chapterId = "", requested = "diagram"] = location.hash.replace(/^#\/?/, "").split("/");
  const course = courses.find(item => item.id === courseId) ?? courses[0];
  const chapter = course.chapters.find(item => item.id === chapterId);
  const allowed = ["diagram", "notes", "recap", "summary", "quiz", "mistakes"];
  const mode = chapter ? (allowed.includes(requested) ? requested : "diagram")
    : chapterId === "review" ? (requested === "guide" ? "review-guide" : "review") : "home";
  const quizKey = `${course.id}/${chapter?.id}/${mode}`;
  if (quiz?.key !== quizKey) quiz = null;

  siteNavigation(course, chapter, mode);
  view.setAttribute("aria-busy", "true");
  let elements = [];
  try {
    if (mode === "home") elements = home(course);
    else if (mode === "review") elements = review(course);
    else if (mode === "review-guide") {
      const markdown = await load(course.review);
      elements = [node("h1", { class: "page-title" }, "复习路线"),
        link("返回总复习", href(course, null, "review"), "button subheading"),
        sectionContent(parseNotes(markdown), course.review)];
    } else {
      elements = [chapterHeader(course, chapter, mode)];
      if (mode === "recap") elements.push(...recap(course, chapter));
      else if (mode === "quiz" || mode === "mistakes") {
        const questions = await load(chapter.quiz, true);
        if (id !== navigation) return;
        elements.push(quizContent(course, chapter, questions, quizKey, mode));
      } else {
        const sections = parseNotes(await load(chapter.markdown));
        if (mode === "diagram") elements.push(...diagram(course, chapter, sections));
        else if (mode === "notes") elements.push(notes(chapter, sections));
        else elements.push(link("返回速记", href(course, chapter, "recap"), "button section-nav"),
          sectionContent(sections.filter(section => /^(本章总结|本章小结)$/.test(section.name)), chapter.markdown));
      }
    }
  } catch {
    elements.push(node("p", { class: "error", role: "alert" }, "课程暂时无法打开。"),
      action("重试", () => navigate()));
  }
  if (id !== navigation) return;
  view.replaceChildren(...elements.filter(Boolean));
  view.setAttribute("aria-busy", "false");
  document.title = `${chapter ? shortTitle(chapter) : course.title} · 课件复习台`;
  if (userNavigation) {
    window.scrollTo(0, 0);
    const heading = view.querySelector("h1");
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }
}

async function start() {
  try {
    const catalog = await load("catalog.json", true);
    if (!Array.isArray(catalog.courses) || !catalog.courses.length) throw Error("Course catalog unavailable");
    courses = catalog.courses;
    await navigate();
    window.addEventListener("hashchange", () => navigate(true));
  } catch {
    view.setAttribute("aria-busy", "false");
    view.replaceChildren(node("p", { class: "error", role: "alert" }, "课程包未能加载。"), action("重试", start));
  }
}

document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  document.querySelector("#study").focus();
});
dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
start();
