// Receives orders from the website and adds each one as a row in this spreadsheet.
// Setup steps are in README.md. The menus and prices are repeated in app.js: change both together.

// Adults order from the set menu: one price for 2 courses, another for 3.
var SET_PRICES = { 2: 22.95, 3: 25.95 };

var ADULT_MENU = {
  starter: [
    'Soup of the Day',
    'Lentil Soup (Vegetarian)',
    'Haggis & Black Pudding Bon Bons',
    'Salt & Chilli Chicken',
    'Garlic Chilli King Prawns with Garlic Bread',
    'Bruschetta'
  ],
  main: [
    'Beer Battered Haddock with Homemade Chips & Peas',
    'Haggis, Neeps, Tatties with Pepper Cream Sauce',
    'Chicken Enchiladas',
    'Chefs Lasagne served with Fries & Salad',
    'Pad Burger with Smoked Bacon & Cheese',
    'Cajun Chicken Pasta',
    'Vegetarian Stroganoff with Wild Rice'
  ],
  dessert: [
    'Sticky Toffee Pudding with Custard',
    "Bailey\u2019s Affogato",
    'Strawberry Pavlova',
    'Chocolate Fudge Cake',
    'Mixed Ice Cream Sundae',
    'Pear & Toffee Crumble'
  ]
};

// Children's dishes are priced individually: dish name, then price.
var CHILD_MENU = {
  starter: {
    'Cheesy Garlic Bread': 3.5,
    'Soup': 3.5,
    'Potato Skins with Cheese': 3.95,
    'Cheesy Nachos': 3.5
  },
  main: {
    'Chicken Goujons': 5.95,
    'Fish Goujons': 5.95,
    'Macaroni': 5.95,
    'Pizza': 7,
    'Steak Pie': 7.5
  },
  dessert: {
    'Ice Cream Sundae': 4.95,
    'Sticky Toffee Pudding': 4.95,
    'Chocolate Fudge Cake': 4.95
  }
};

// Children's dishes are written to the sheet with this prefix, so the restaurant can tell
// a child's Chocolate Fudge Cake from an adult's.
var CHILD_PREFIX = 'Child: ';

var COURSES = ['starter', 'main', 'dessert'];
var HEADERS = ['Submitted', 'Name', 'Starter', 'Main Course', 'Dessert', 'Courses', 'Cost (\u00a3)', 'Allergies / Notes', 'Menu'];
var TOTALS_SHEET = 'Totals';

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var order = parseOrder_(JSON.parse(e.postData.contents));
    lock.waitLock(20000);
    var book = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = book.getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
    sheet.appendRow([
      new Date(), order.name, order.starter, order.main, order.dessert,
      order.courses, order.cost, order.notes, order.menu
    ]);
    // Sheets created before the children's menu have no Menu heading yet.
    var menuHeading = sheet.getRange(1, HEADERS.length);
    if (!menuHeading.getValue()) menuHeading.setValue('Menu');
    ensureTotals_(book, sheet);
    return json_({ ok: true, courses: order.courses, cost: order.cost });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json_({ ok: true, message: 'The order endpoint is running.' });
}

function parseOrder_(data) {
  var name = clean_(data.name, 80);
  if (!name) throw new Error('A name is required.');
  var notes = clean_(data.notes, 500);
  return data.menu === 'child' ? childOrder_(data, name, notes) : adultOrder_(data, name, notes);
}

function adultOrder_(data, name, notes) {
  var picks = COURSES.map(function (course) {
    var value = String(data[course] || '');
    if (!value && course !== 'main') return '';
    if (ADULT_MENU[course].indexOf(value) === -1) throw new Error('Unknown ' + course + ' choice.');
    return value;
  });
  var courses = picks.filter(String).length;
  if (courses < 2) throw new Error('Choose a main course with a starter, a dessert or both.');
  return {
    name: name, starter: picks[0], main: picks[1], dessert: picks[2],
    courses: courses, cost: SET_PRICES[courses], notes: notes, menu: 'Adult'
  };
}

function childOrder_(data, name, notes) {
  var pence = 0;
  var picks = COURSES.map(function (course) {
    var value = String(data[course] || '');
    if (!value) return '';
    if (!Object.prototype.hasOwnProperty.call(CHILD_MENU[course], value)) {
      throw new Error('Unknown child menu ' + course + ' choice.');
    }
    pence += Math.round(CHILD_MENU[course][value] * 100);
    return CHILD_PREFIX + value;
  });
  var courses = picks.filter(String).length;
  if (!courses) throw new Error('Choose at least one dish from the child menu.');
  return {
    name: name, starter: picks[0], main: picks[1], dessert: picks[2],
    courses: courses, cost: pence / 100, notes: notes, menu: 'Children'
  };
}

// Trims free text and stops it being read as a spreadsheet formula.
function clean_(value, max) {
  var text = String(value || '').trim().slice(0, max);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

// Adds a Totals tab for the restaurant (count per dish, then who has allergies or notes), if it is not there yet.
function ensureTotals_(book, orders) {
  if (book.getSheetByName(TOTALS_SHEET)) return;
  var totals = book.insertSheet(TOTALS_SHEET);
  var source = "'" + orders.getName().replace(/'/g, "''") + "'!";
  var columns = { starter: 'C', main: 'D', dessert: 'E' };
  var titles = { starter: 'STARTERS', main: 'MAIN COURSES', dessert: 'DESSERTS' };
  var rows = [['Dish', 'Orders']];

  function countRow(course, label, value) {
    var range = source + columns[course] + '2:' + columns[course];
    rows.push([label, '=COUNTIF(' + range + ',"' + value.replace(/"/g, '""') + '")']);
  }

  COURSES.forEach(function (course) {
    rows.push([titles[course], '']);
    ADULT_MENU[course].forEach(function (dish) { countRow(course, dish, dish); });
    rows.push(['', '']);
  });
  COURSES.forEach(function (course) {
    rows.push(['CHILD MENU ' + titles[course], '']);
    Object.keys(CHILD_MENU[course]).forEach(function (dish) {
      countRow(course, dish + ' (' + CHILD_MENU[course][dish].toFixed(2) + ')', CHILD_PREFIX + dish);
    });
    rows.push(['', '']);
  });

  var menu = source + 'I2:I';
  var courses = source + 'F2:F';
  rows.push(['People ordered', '=COUNTA(' + source + 'B2:B)']);
  rows.push(['Adults, 2 courses', '=COUNTIFS(' + courses + ',2,' + menu + ',"<>Children")']);
  rows.push(['Adults, 3 courses', '=COUNTIFS(' + courses + ',3,' + menu + ',"<>Children")']);
  rows.push(['Children', '=COUNTIF(' + menu + ',"Children")']);
  rows.push(['Total cost (\u00a3)', '=SUM(' + source + 'G2:G)']);
  rows.push(['', '']);
  rows.push(['ALLERGIES / NOTES', '']);
  var hasNote = source + 'H2:H<>""';
  rows.push([
    '=IFERROR(FILTER(' + source + 'B2:B,' + hasNote + '),"None")',
    '=IFERROR(FILTER(' + source + 'H2:H,' + hasNote + '),"")'
  ]);
  totals.getRange(1, 1, rows.length, 2).setValues(rows);
  totals.getRange(1, 1, 1, 2).setFontWeight('bold');
  totals.setColumnWidth(1, 420);
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
