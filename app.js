// The menus and prices are repeated in apps-script/Code.gs, which re-checks every order.
// Change both files together.

// Adults order from the set menu: one price for 2 courses, another for 3.
const SET_PRICES = { 2: 22.95, 3: 25.95 };

// Children's dishes are priced individually, so each one carries its own price.
const MENUS = {
  adult: [
    {
      id: "starter",
      title: "Starter",
      skip: "No starter",
      dishes: [
        { name: "Soup of the Day" },
        { name: "Lentil Soup (Vegetarian)" },
        { name: "Haggis & Black Pudding Bon Bons" },
        { name: "Salt & Chilli Chicken" },
        { name: "Garlic Chilli King Prawns with Garlic Bread" },
        { name: "Bruschetta" },
      ],
    },
    {
      id: "main",
      title: "Main Course",
      dishes: [
        { name: "Beer Battered Haddock with Homemade Chips & Peas" },
        { name: "Haggis, Neeps, Tatties with Pepper Cream Sauce" },
        { name: "Chicken Enchiladas" },
        { name: "Chefs Lasagne served with Fries & Salad" },
        { name: "Pad Burger with Smoked Bacon & Cheese" },
        { name: "Cajun Chicken Pasta" },
        { name: "Vegetarian Stroganoff with Wild Rice" },
      ],
    },
    {
      id: "dessert",
      title: "Dessert",
      skip: "No dessert",
      dishes: [
        { name: "Sticky Toffee Pudding with Custard" },
        { name: "Bailey’s Affogato" },
        { name: "Strawberry Pavlova" },
        { name: "Chocolate Fudge Cake" },
        { name: "Mixed Ice Cream Sundae" },
        { name: "Pear & Toffee Crumble" },
      ],
    },
  ],
  child: [
    {
      id: "starter",
      title: "Starter",
      skip: "No starter",
      dishes: [
        { name: "Cheesy Garlic Bread", price: 3.5 },
        { name: "Soup", price: 3.5 },
        { name: "Potato Skins with Cheese", price: 3.95 },
        { name: "Cheesy Nachos", price: 3.5 },
      ],
    },
    {
      id: "main",
      title: "Main Course",
      skip: "No main course",
      dishes: [
        { name: "Chicken Goujons", price: 5.95 },
        { name: "Fish Goujons", price: 5.95 },
        { name: "Macaroni", price: 5.95 },
        { name: "Pizza", price: 7 },
        { name: "Steak Pie", price: 7.5 },
      ],
    },
    {
      id: "dessert",
      title: "Dessert",
      skip: "No dessert",
      dishes: [
        { name: "Ice Cream Sundae", price: 4.95 },
        { name: "Sticky Toffee Pudding", price: 4.95 },
        { name: "Chocolate Fudge Cake", price: 4.95 },
      ],
    },
  ],
};

const COURSE_IDS = ["starter", "main", "dessert"];

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const $ = (id) => document.getElementById(id);
const endpoint = (window.ORDER_ENDPOINT || "").trim();

const form = $("form");
const submitBtn = $("submit");
let sending = false;
let dirty = false;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function currentMenu() {
  return new FormData(form).get("menu") === "child" ? "child" : "adult";
}

function renderCourses() {
  const groups = MENUS[currentMenu()].map((course) => {
    const fieldset = el(
      "fieldset",
      { class: "card", id: `${course.id}-group`, "aria-describedby": `${course.id}-error` },
      el("legend", { text: course.title })
    );
    const options = course.skip ? [...course.dishes, null] : course.dishes;
    for (const dish of options) {
      const input = el("input", { type: "radio", name: course.id, value: dish ? dish.name : "" });
      const label = el(
        "label",
        { class: dish ? "option" : "option none" },
        input,
        el("span", { class: "dish", text: dish ? dish.name : course.skip })
      );
      if (dish && dish.price) label.append(el("span", { class: "price", text: gbp.format(dish.price) }));
      fieldset.append(label);
    }
    fieldset.append(el("p", { class: "error", id: `${course.id}-error`, hidden: "" }));
    return fieldset;
  });
  $("courses").replaceChildren(...groups);
}

function readOrder() {
  const data = new FormData(form);
  const order = {
    menu: currentMenu(),
    name: (data.get("name") || "").trim(),
    starter: data.get("starter") || "",
    main: data.get("main") || "",
    dessert: data.get("dessert") || "",
    notes: (data.get("notes") || "").trim(),
  };
  order.courses = COURSE_IDS.filter((id) => order[id]).length;
  if (order.menu === "child") {
    const prices = MENUS.child.map((course) => {
      const dish = course.dishes.find((d) => d.name === order[course.id]);
      return dish ? dish.price : 0;
    });
    order.cost = order.courses ? Math.round(prices.reduce((a, b) => a + b, 0) * 100) / 100 : null;
  } else {
    order.cost = order.main ? SET_PRICES[order.courses] ?? null : null;
  }
  return order;
}

function updateTotal() {
  const order = readOrder();
  let label;
  if (order.menu === "child") {
    label = order.courses ? `Children’s menu, ${order.courses} ${order.courses === 1 ? "dish" : "dishes"}` : "Pick at least 1 dish";
  } else if (!order.main) label = "Pick a main course";
  else if (order.courses < 2) label = "Add a starter or a dessert";
  else label = `${order.courses} courses`;
  $("total-label").textContent = label;
  $("total-price").textContent = order.cost ? gbp.format(order.cost) : "";
}

function setError(id, message) {
  const node = $(`${id}-error`);
  node.textContent = message || "";
  node.hidden = !message;
  if (id === "name") $("name").setAttribute("aria-invalid", message ? "true" : "false");
}

function findErrors(order) {
  const errors = {};
  if (!order.name) errors.name = "Enter a name so the organiser knows whose order this is.";
  if (order.menu === "child") {
    if (!order.courses) errors.main = "Choose at least 1 dish from the children’s menu.";
  } else if (!order.main) {
    errors.main = "Choose a main course.";
  } else if (order.courses < 2) {
    errors.dessert = "The set menu is 2 or 3 courses. Add a starter or a dessert.";
  }
  return errors;
}

function validate(order) {
  const errors = findErrors(order);
  for (const id of ["name", ...COURSE_IDS]) setError(id, errors[id]);

  const first = ["name", "main", "dessert"].find((id) => errors[id]);
  if (first) {
    const target = first === "name" ? $("name") : form.querySelector(`input[name="${first}"]`);
    target.focus();
    target.closest(".card").scrollIntoView({ block: "center" });
  }
  return !first;
}

function showFormError(message) {
  $("form-error").textContent = message || "";
  $("form-error").hidden = !message;
}

async function send(order) {
  // text/plain keeps this a "simple" request: Apps Script web apps cannot answer a CORS preflight.
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(order),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || "The order was rejected.");
  return result;
}

// A short confetti fall when an order goes through. Skipped for people who ask for less motion.
function celebrate() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colours = ["#e9c46a", "#f7b7a3", "#d98a9a", "#7a1f2b", "#f4d58d"];
  const layer = el("div", { class: "confetti", "aria-hidden": "true" });
  for (let i = 0; i < 70; i++) {
    const piece = el("i");
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colours[i % colours.length];
    piece.style.animationDuration = `${2 + Math.random() * 2}s`;
    piece.style.animationDelay = `${Math.random() * 0.6}s`;
    piece.style.setProperty("--drift", `${Math.random() * 120 - 60}px`);
    piece.style.setProperty("--spin", `${Math.random() * 720 - 360}deg`);
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 5000);
}

function showDone(order) {
  $("done-intro").textContent = `Thanks. The organiser has this order for ${order.name}:`;
  const basis = order.menu === "child" ? "children’s menu" : `${order.courses} courses`;
  const rows = [
    ["Starter", order.starter || "None"],
    ["Main course", order.main || "None"],
    ["Dessert", order.dessert || "None"],
    ["Allergies or dietary needs", order.notes || "None given"],
    ["Cost", `${gbp.format(order.cost)} (${basis})`],
  ];
  $("done-summary").replaceChildren(
    ...rows.map(([term, value]) => el("div", {}, el("dt", { text: term }), el("dd", { text: value })))
  );
  form.hidden = true;
  $("done").hidden = false;
  celebrate();
  $("done").focus();
  $("done").scrollIntoView({ block: "start" });
}

form.addEventListener("change", (event) => {
  if (event.target.name !== "menu") return;
  renderCourses();
  updateTotal();
});

form.addEventListener("input", () => {
  dirty = true;
  updateTotal();
  const errors = findErrors(readOrder());
  for (const id of ["name", ...COURSE_IDS]) if (!errors[id]) setError(id, "");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (sending) return;
  showFormError("");
  const order = readOrder();
  if (!validate(order)) return;
  if (!endpoint) {
    showFormError("Ordering isn’t open yet. Ask the organiser when you can send your order.");
    return;
  }

  sending = true;
  submitBtn.disabled = true;
  submitBtn.textContent = "Sending…";
  try {
    await send(order);
    dirty = false;
    showDone(order);
  } catch (error) {
    console.error(error);
    showFormError(
      "Your order didn’t go through. Check your connection and press Send My Order again. If it keeps failing, message the organiser your choices."
    );
  } finally {
    sending = false;
    submitBtn.disabled = false;
    submitBtn.textContent = "Send My Order";
  }
});

$("another").addEventListener("click", () => {
  form.reset();
  renderCourses();
  updateTotal();
  $("done").hidden = true;
  form.hidden = false;
  $("name").focus();
  window.scrollTo({ top: 0 });
});

window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});

renderCourses();
$("price-2").textContent = gbp.format(SET_PRICES[2]);
$("price-3").textContent = gbp.format(SET_PRICES[3]);
$("closed").hidden = Boolean(endpoint);
updateTotal();
