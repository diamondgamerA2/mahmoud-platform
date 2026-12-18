/* الكتالوج (الكورسات والشهور والدروس) من Supabase.
   لازم يتحمّل بعد supabase-client.js، وبيملّا GRADES بنفس الشكل القديم. */
const GRADES = {};

function createCatalogCover(courseId, month, { eager = false, heading = "h3" } = {}) {
  const course = GRADES[courseId];
  const gradeNumber = /^chemistry([123])$/.exec(courseId)?.[1];
  const editionCover = gradeNumber && String(month.id) === "2"
    ? `posters/chemistry-grade-${gradeNumber}-month-2.jpg` : "";
  const gradeCover = gradeNumber ? `posters/chemistry-grade-${gradeNumber}.jpg` : "";
  const covers = [...new Set([month.cover, month.poster, editionCover, String(month.id) === "1" && gradeCover,
    course?.poster, gradeCover, "posters/default.webp"].filter(Boolean))];

  const cover = document.createElement("div");
  cover.className = "catalog-cover";
  if (gradeNumber) cover.dataset.grade = gradeNumber;
  const image = document.createElement("img");
  image.alt = "";
  image.loading = eager ? "eager" : "lazy";
  image.decoding = "async";
  let position = 0;
  image.onerror = () => {
    if (++position < covers.length) image.src = covers[position];
    else {
      image.onerror = null;
      image.hidden = true;
    }
  };
  image.src = covers[position];

  const caption = document.createElement("div");
  caption.className = "catalog-cover-caption";
  const grade = document.createElement("span");
  grade.className = "catalog-cover-grade";
  grade.textContent = course?.grade || course?.title || "الكيمياء";
  const title = document.createElement(heading);
  title.className = "catalog-cover-title";
  title.textContent = month.title;
  const details = document.createElement("span");
  details.className = "catalog-cover-details";
  const count = month.lessons.filter(Boolean).length;
  const formatted = new Intl.NumberFormat("ar-EG").format(count);
  details.textContent = count === 1 ? "محاضرة واحدة" : count === 2 ? "محاضرتان"
    : count > 2 && count <= 10 ? `${formatted} محاضرات` : `${formatted} محاضرة`;
  caption.append(grade, title, details);
  cover.append(image, caption);
  return cover;
}

async function loadCatalog(includeHidden) {
  let cq = sb.from("courses").select("*").order("sort").order("id");
  if (!includeHidden) cq = cq.eq("active", true);
  const [c, m, l] = await Promise.all([
    cq,
    sb.from("course_months").select("*").order("id"),
    /* file_url و board_url مابقوش مقروئين من الجدول (ملفات مدفوعة).
       اللينك بييجي من دالة open_lesson_file بعد ما تتأكد من الاشتراك. */
    sb.from("course_lessons").select("course_id,month_id,idx,title,time_text,descr").order("idx")
  ]);
  const err = c.error || m.error || l.error;
  if (err) { console.error(err.message); return false; }

  Object.keys(GRADES).forEach((k) => delete GRADES[k]);
  c.data.forEach((r) => {
    GRADES[r.id] = {
      grade: r.grade, title: r.title, summary: r.summary, goal: r.goal,
      content: r.content || [], price: r.price_text, poster: r.image_url,
      active: r.active, months: []
    };
  });
  m.data.forEach((r) => {
    const g = GRADES[r.course_id];
    if (g) g.months.push({ id: r.id, title: r.title, price: r.price, poster: r.poster_url, lessons: [] });
  });
  l.data.forEach((r) => {
    const g = GRADES[r.course_id];
    const mo = g && g.months.find((x) => x.id === r.month_id);
    if (mo) mo.lessons[r.idx] = {
      title: r.title, time: r.time_text, desc: r.descr,
      fileUrl: "", boardUrl: "", videoUrl: ""
    };
  });
  return true;
}

const CATALOG_READY = loadCatalog(false);
