const currency = new Intl.NumberFormat("de-DE", {style: "currency", currency: "EUR"});
const wholeCurrency = new Intl.NumberFormat("de-DE", {
  style:"currency", currency:"EUR", minimumFractionDigits:0, maximumFractionDigits:0
});
const exactEuro = cents => currency.format(cents / 100);
const roundedEuro = cents => wholeCurrency.format(Math.ceil(cents / 100) || 0);
const editAmount = cents => (cents / 100).toFixed(2).replace(".", ",");
const periods = {1:"Monatlich", 3:"Vierteljährlich", 6:"Halbjährlich", 12:"Jährlich"};
const categories = {
  other:"Sonstiges", home:"Wohnung", car:"Auto", food:"Familienbedarf",
  subscription:"Abo", insurance:"Versicherung", provision:"Vorsorge"
};
const categoryIcons = {
  home:"M3 10 12 3l9 7v10H3z M9 20v-7h6v7",
  car:"M3 12l2-6h14l2 6v6H3z M3 12h18 M6 15h1 M17 15h1 M5 18v2 M19 18v2",
  food:"M12 21 4 13C-2 6 7 0 12 7c5-7 14-1 8 6Z",
  subscription:"M4 10a8 8 0 0 1 14-3l2 2 M20 4v5h-5 M20 14a8 8 0 0 1-14 3l-2-2 M4 20v-5h5",
  insurance:"M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5Z M8.5 11.5l2.5 2.5 4.5-5",
  provision:"M5 21h14 M12 21v-6 M12 15Q3 15 3 6Q12 6 12 15Z M12 12Q12 3 21 3Q21 12 12 12Z",
  other:"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z"
};
const badge = (key, label=categories[key]) => `<span class="category" data-category="${key}">
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${categoryIcons[key]}"/></svg>${label}</span>`;
const expenseOrder = new Intl.Collator("de-DE", {sensitivity:"base", numeric:true});
const compareCategories = (a,b) => expenseOrder.compare(categories[a],categories[b]);
const categoryOptions = Object.fromEntries(
  Object.entries(categories).sort(([a],[b]) => compareCategories(a,b))
);
const tone = (index, swapped) => index === (swapped ? 1 : 0) ? "blue" : "green";
const esc = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;")
  .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");

function readAmount(input) {
  const match = input.trim().match(/^(\d{1,7})(?:[,.](\d{1,2}))?$/);
  if (!match) throw Error("Betrag ohne Tausenderpunkt mit höchstens zwei Nachkommastellen eingeben.");
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
}

const styles = `
  :host{display:block;height:100%;overflow:auto;overflow-wrap:anywhere;color:var(--primary-text-color,#202b32);
    background:var(--primary-background-color,#f5f7f9);font:15px/1.45 Roboto,system-ui,sans-serif;
    --line:var(--divider-color,#dce2e7);--paper:var(--card-background-color,#fff);
    --accent:var(--primary-color,#007eab);--dim:var(--secondary-text-color,#546675);
    --blue-ink:#1356ac;--blue-dot:#3080ec;--blue-bg:#eaf3ff;
    --green-ink:#086439;--green-dot:#15a464;--green-bg:#e4f7ed}
  :host([dark]){--blue-ink:#9ccaff;--blue-dot:#68adff;--blue-bg:#1a3352;
    --green-ink:#85e5b3;--green-dot:#46d38a;--green-bg:#153d2c}
  [data-tone=blue]{--ink:var(--blue-ink);--dot:var(--blue-dot);--tint:var(--blue-bg)}
  [data-tone=green]{--ink:var(--green-ink);--dot:var(--green-dot);--tint:var(--green-bg)}
  .person{color:var(--ink);font-weight:600}
  .marked::before{content:"";display:inline-block;width:9px;height:9px;background:var(--dot);
    border-radius:50%;vertical-align:1px;margin-right:6px}
  *{box-sizing:border-box}main{max-width:1840px;margin:auto;padding:20px 20px 60px}
  header,.row,.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  header{container-type:inline-size;min-height:calc(var(--header-height,56px) + var(--safe-area-inset-top,0px));
    padding:var(--safe-area-inset-top,0px) 16px 0;background:var(--paper);border-bottom:1px solid var(--line)}
  @media(min-width:621px){
    :host(:not([narrow="true"])) header{padding-left:36px}
  }
  .panel-title{display:flex;align-items:center;gap:4px;flex:1}
  #menu{display:none;place-items:center;flex:none;width:44px;height:44px;padding:0;border:0;margin-left:-8px}
  :host([narrow="true"]) #menu{display:grid}
  .round-switch{display:flex;align-items:center;gap:8px;min-height:42px;font-size:14px;cursor:pointer}
  .round-switch[hidden]{display:none}
  #access-label{font-size:14px;color:var(--dim);margin-right:auto}
  #round-up{appearance:none;flex:none;width:38px;height:22px;min-height:0;margin:0;padding:3px;
    background:var(--dim);border:0;border-radius:12px;cursor:pointer}
  #round-up::before{content:"";display:block;width:16px;height:16px;border-radius:50%;background:white}
  #round-up:checked{background:var(--accent)}
  #round-up:checked::before{transform:translateX(16px)}
  #round-up:focus-visible{outline:2px solid currentColor;outline-offset:3px}
  #round-up:disabled{opacity:.55;cursor:wait}
  @container (max-width:530px){
    .panel-title{flex-basis:100%}
    .round-switch{margin-right:auto}
  }
  @container (max-width:590px){
    :host([narrow="true"]) .panel-title{flex-basis:100%}
    :host([narrow="true"]) .round-switch{margin-right:auto}
  }
  @container (max-width:330px){
    .round-switch{font-size:13px;gap:6px}
    #refresh{font-size:13px;padding:7px 9px}
  }
  .row{justify-content:space-between}.actions{justify-content:flex-end}
  h1,h2,p{margin:0}h1{font-size:20px;font-weight:500;flex:1}h2{font-size:18px;font-weight:550}
  button,input,select{font:inherit;color:inherit;min-height:42px}
  button{cursor:pointer;background:transparent;border:1px solid var(--line);border-radius:22px;padding:7px 15px}
  button:hover{background:color-mix(in srgb,var(--accent) 10%,transparent)}
  button.primary{background:var(--accent);color:var(--text-primary-color,#fff);border-color:transparent}
  button:disabled{opacity:.55;cursor:wait}
  section,.summary{padding:20px;border-radius:16px;background:var(--paper);border:1px solid var(--line)}
  #view,section{container-type:inline-size}
  .dashboard,.overview{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
  .dashboard{margin-top:16px}
  @container (min-width:928px){
    .dashboard{grid-template-columns:minmax(552px,1fr) minmax(0,1fr)}
  }
  @container (min-width:928px) and (max-width:1300px){
    section{padding:16px}
  }
  .summaries{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
  .summary{display:flex;flex-direction:column;justify-content:space-between;gap:4px;padding:16px}
  @container (max-width:815px){
    .summaries{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  }
  .summary:last-child{background:linear-gradient(110deg,var(--blue-bg),var(--green-bg))}
  .summary strong{font-size:clamp(20px,3vw,30px);display:block;font-weight:550}
  .summary,td,strong,output{font-variant-numeric:tabular-nums}
  small,.summary span{color:var(--dim);font-size:14px}small{display:block}
  table{width:100%;border-collapse:collapse;margin:12px 0;color:inherit;font:inherit}
  td,th{text-align:right;padding:9px 0 9px 10px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
  th{font-weight:500;color:var(--dim)}td:first-child,th:first-child{text-align:left;padding-left:0;width:40%}
  td:not(:first-child),th:not(:first-child){width:30%;padding-right:clamp(4px,1vw,12px)}
  th[data-tone]{background:var(--tint);color:var(--ink);font-weight:600;border-radius:10px 10px 0 0}
  td[data-tone]{background:color-mix(in srgb,var(--tint) 48%,var(--paper));color:var(--ink)}
  table:not(.breakdown) tbody tr:last-child td[data-tone]{font-weight:600}
  .split-options{display:flex;gap:4px;padding:4px;margin-top:16px;border-radius:12px;
    background:color-mix(in srgb,var(--line) 45%,var(--paper))}
  .split-options button{flex:1;min-width:0;padding:6px 4px;border:1px solid transparent;
    color:var(--dim);font-size:14px;font-weight:500;line-height:1.25;border-radius:9px}
  .split-options button[aria-pressed=true]{color:inherit;background:var(--paper);border-color:var(--line);
    font-weight:650;box-shadow:0 1px 3px #0001}
  .split-direction{text-align:center;padding:16px 0}
  #share-result table{margin-top:0}
  #share-result .net-cost td{font-weight:600}
  #share-result .net-cost td[data-tone]{font-size:18px;background:var(--tint)}
  @container (max-width:500px){
    .split-options{gap:2px;padding:3px}
    .split-options button{font-size:13px;min-height:44px}
    .split-options button:first-child{flex:.58}
    .split-direction{font-size:14px}
    #share-result .net-cost td[data-tone]{font-size:14px}
    #share-result td:not(:first-child){padding-inline:3px 5px}
  }
  .model,.columns,.before{display:grid;grid-template-columns:1.35fr 1.15fr 1fr 1fr;gap:12px;align-items:center}
  .model{padding:14px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
  .columns{padding:14px 0 8px;color:var(--dim);font-size:14px}
  .model>*{min-width:0}.model h3{margin:0;font-size:16px;font-weight:550}
  .remaining,.columns .person{text-align:right;padding-right:14px}
  .remaining{padding:10px 14px;border-radius:10px;color:var(--ink);background:var(--tint)}
  .remaining strong{font-size:18px;font-weight:600}
  .remaining small{display:none;color:inherit;font-weight:500}
  .negative{color:#ae2030}:host([dark]) .negative{color:#ffabb2}
  .transfer strong{font-size:16px;font-weight:600}
  .unavailable{grid-column:2/-1;color:var(--dim)}
  .before{padding-top:14px;border-top:1px solid var(--line);font-size:14px}
  .before>strong{grid-column:span 2;color:var(--dim);font-weight:500}
  .before span{text-align:right;color:var(--ink);padding-right:14px}
  .before span strong{display:block;font-size:16px}
  @container (max-width:660px){
    .columns{display:none}
    .model,.before{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start}
    .before span,.remaining{text-align:left;padding:8px 10px}
    .before span{padding-block:0}
    .model:first-of-type{margin-top:12px}
    .model h3{font-size:15px}.model small{font-size:13px}
    .remaining small{display:block}.remaining strong{font-size:16px}
    .transfer{text-align:right}.unavailable{grid-column:1/-1}
  }
  .item{width:100%;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto 18px;
    align-items:center;text-align:left;gap:12px;overflow-wrap:anywhere;
    padding:13px 0;border:0;border-bottom:1px solid var(--line);border-radius:0}
  .item strong{text-align:right}.items{margin:10px 0}.item:last-child{border:0}
  .item>span:first-child{position:relative;padding-left:13px}
  .item>span:first-child::before{content:"";position:absolute;inset:2px auto 2px 0;
    width:4px;border-radius:4px;background:var(--dot)}
  .item>span:last-child{text-align:center}.item .original{text-align:right}
  .payer-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));
    gap:16px;margin-top:16px}
  .payer{min-width:0;container-type:inline-size}
  .payer-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;
    background:var(--tint);color:var(--ink);border-radius:12px;padding:12px 14px;gap:8px}
  .payer-head h3{margin:0 0 2px;font-size:15px;font-weight:550}
  .payer-head strong{font-size:21px;font-weight:600}
  .payer-head button{background:var(--paper);border-color:transparent;font-weight:550;
    color:var(--ink);font-size:14px;padding:6px 12px}
  .payer-head button:hover{border-color:var(--dot)}
  .expense-group{margin-top:16px}
  .expense-group h4{display:flex;align-items:center;justify-content:space-between;
    flex-wrap:wrap;gap:4px 8px;margin:0;padding:8px 10px;border-radius:8px;
    font-size:14px;font-weight:600;background:color-mix(in srgb,var(--tint) 55%,var(--paper))}
  .expense-group h4 strong{color:var(--ink);font-weight:600}
  .item.expense{grid-template-columns:minmax(0,1fr) auto 14px;gap:7px 8px;padding:15px 3px}
  .expense>span:first-child{padding-left:0;font-weight:500}
  .expense>span:first-child::before{display:none}
  .expense strong{grid-row:1;grid-column:2;font-weight:600}
  .expense .category{grid-column:1;grid-row:2}
  .item.expense .original{grid-column:2;grid-row:2;text-align:right;font-size:13px;color:var(--dim);padding:0}
  .item.expense .original small{display:block;font-size:12px;margin:0}
  .expense>span:last-child{grid-row:1/3;grid-column:3;color:var(--dim);font-size:19px}
  [data-category=home]{--cat-ink:#6536a8;--cat-bg:#f0eaff}
  [data-category=car]{--cat-ink:#934200;--cat-bg:#ffefd9}
  [data-category=food]{--cat-ink:#a3275b;--cat-bg:#fce7f1}
  [data-category=subscription]{--cat-ink:#006672;--cat-bg:#def6f9}
  [data-category=insurance]{--cat-ink:#705300;--cat-bg:#fff4bb}
  [data-category=provision]{--cat-ink:#416417;--cat-bg:#e9f7d3}
  [data-category=other]{--cat-ink:#475569;--cat-bg:#e9edf3}
  :host([dark]) [data-category=home]{--cat-ink:#d7baff;--cat-bg:#3f2d5a}
  :host([dark]) [data-category=car]{--cat-ink:#ffc179;--cat-bg:#503319}
  :host([dark]) [data-category=food]{--cat-ink:#ffacce;--cat-bg:#53283e}
  :host([dark]) [data-category=subscription]{--cat-ink:#8ae5ed;--cat-bg:#143e47}
  :host([dark]) [data-category=insurance]{--cat-ink:#ffe173;--cat-bg:#463d14}
  :host([dark]) [data-category=provision]{--cat-ink:#c2ed90;--cat-bg:#30441d}
  :host([dark]) [data-category=other]{--cat-ink:#d6deea;--cat-bg:#354150}
  .category{display:inline-flex;align-items:center;justify-self:start;gap:6px;border-radius:8px;
    background:var(--cat-bg);color:var(--cat-ink);padding:5px 9px;font-size:13px;font-weight:550}
  .category svg{width:16px;height:16px;flex-shrink:0}
  .expense .category{padding:4px 7px;font-size:12px;gap:4px}
  .expense .category svg{width:14px;height:14px}
  @container (max-width:350px){
    .payer-head{padding:10px}.payer-head strong{font-size:18px}
    .item.expense{gap:7px 5px}
  }
  @container (max-width:300px){
    .expense-group h4{font-size:13px;padding:8px}
    .item.expense{font-size:14px}
  }
  .breakdown{margin-bottom:0}
  .breakdown tr>:first-child{width:34%}
  .breakdown tr>:not(:first-child){width:22%}
  .breakdown tr>:last-child{font-weight:600;color:inherit}
  .breakdown tfoot>* >*{font-weight:600;border-top:2px solid var(--line);border-bottom:0}
  .breakdown tfoot th{color:inherit}
  .breakdown small{display:none}
  @container (max-width:560px){
    .breakdown,.breakdown tbody,.breakdown tfoot{display:block}
    .breakdown thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    .breakdown tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center;
      gap:8px;padding:12px 0;border-top:1px solid var(--line)}
    .breakdown tr>:first-child,.breakdown tr>:not(:first-child){
      width:auto;border:0;padding:0;min-width:0;font-size:14px}
    .breakdown tr>:last-child{grid-area:1/2;font-size:15px}
    .breakdown tr>td[data-tone]{padding:6px 9px;border-radius:8px;text-align:left;font-weight:550}
    .breakdown small{display:block;color:inherit;font-size:12px}
    .breakdown .category{font-size:12px;padding:4px 6px;gap:4px}
    .breakdown tfoot tr{border-top:2px solid var(--line);padding-bottom:0}
  }
  dialog{background:var(--paper);color:inherit;border:0;border-radius:18px;width:min(460px,94%);padding:22px}
  dialog::backdrop{background:rgb(0 0 0/.45)}form{display:grid;gap:14px}
  label{display:grid;gap:5px;min-width:0}input,select{border:1px solid var(--line);border-radius:8px;
    background:var(--paper);padding:8px;width:100%;min-width:0;font-size:16px}
  .fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .fields[data-tone]{padding:12px;background:var(--tint);border-radius:12px}
  select[data-tone]{border-left:5px solid var(--dot);color:var(--ink);font-weight:600}
  select[data-category]{color:var(--cat-ink);background:var(--cat-bg);font-weight:550}
  option{color:var(--primary-text-color,#202b32);background:var(--paper)}
  .check{display:flex;align-items:center;gap:10px;cursor:pointer}
  .check input{width:20px;height:20px;min-height:20px;flex-shrink:0;accent-color:var(--accent)}
  .danger,[role=alert]{color:var(--error-color,#b22222)}.danger{margin-right:auto}
  [role=alert]:not(:empty){padding:12px 0}
  @container (max-width:500px){
    .actions button{padding:8px 11px;font-size:14px}
    .extra{grid-template-columns:minmax(0,1fr) auto 16px;gap:4px 7px}
    .extra .original{grid-row:2;grid-column:1/3;text-align:left;font-size:13px;color:var(--dim);padding-left:13px}
    .extra .original small{display:inline;margin-left:6px}.extra strong{grid-column:2;grid-row:1}
    .extra>span:last-child{grid-column:3;grid-row:1}td,th{font-size:13px;padding:9px 0 9px 4px}
  }
  @media(max-width:620px){
    main{padding:12px 10px 48px}section,.summary{padding:13px}
    .summary strong{font-size:clamp(16px,4.7vw,22px)}
    .summary span{font-size:13px}
    header{padding:calc(6px + var(--safe-area-inset-top,0px)) 12px 6px;gap:4px}h1{font-size:17px}button{padding:8px 11px;font-size:14px}
    :host(:not([narrow])) #menu{display:grid}
    .fields{grid-template-columns:1fr}dialog{padding:16px}
  }
`;

class BudgetPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML = `<style>${styles}</style>
      <header>
        <div class="panel-title">
          <button type="button" id="menu" aria-label="Menü öffnen">
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2"/>
            </svg>
          </button>
          <h1>Haushaltsbudget</h1>
        </div>
        <span id="access-label" hidden>Nur Lesen</span>
        <label class="round-switch" hidden><input type="checkbox" role="switch" id="round-up" disabled>Auf volle Euro aufrunden</label>
        <button id="refresh">Neu laden</button>
      </header>
      <main><p id="error" role="alert"></p><div id="view">Budget wird geladen …</div></main>
      <dialog aria-labelledby="heading"></dialog>`;
    this.$("#menu").onclick = () => this.dispatchEvent(
      new CustomEvent("hass-toggle-menu",{bubbles:true, composed:true}));
    this.$("#refresh").onclick = () => this.request();
    this.$("#round-up").onchange = event => {
      if (!this.state?.can_edit) return;
      const data = {...this.state.data};
      if (event.target.checked) data.round_up = true;
      else delete data.round_up;
      this.request(data);
    };
  }

  $(query) { return this.shadowRoot.querySelector(query); }

  set narrow(value) {
    this.setAttribute("narrow", String(value));
  }

  set hass(value) {
    const changed = this._hass?.connection !== value?.connection || this._hass?.user?.id !== value?.user?.id;
    this._hass = value;
    const dark = value?.themes?.darkMode ?? matchMedia("(prefers-color-scheme: dark)").matches;
    if (this.hasAttribute("dark") !== dark) this.toggleAttribute("dark", dark);
    if (changed) {
      this.busy = null;
      this.clearBudget();
    }
    if (value && (changed || !this.started)) {
      this.started = true;
      this.request();
    }
  }

  clearBudget() {
    this.state = null;
    const dialog = this.$("dialog");
    dialog.close();
    dialog.replaceChildren();
    this.$("#view").replaceChildren();
    this.$("#access-label").hidden = true;
    this.$(".round-switch").hidden = true;
    this.$("#round-up").checked = false;
  }

  async request(data) {
    if (this.busy || (data && !this.state?.can_edit)) return;
    const pending = Symbol();
    this.busy = pending;
    const roundUp = this.$("#round-up");
    roundUp.disabled = true;
    const dialog = this.$("dialog");
    const error = this.$(dialog.open ? "#formError" : "#error");
    error.textContent = "";
    this.shadowRoot.querySelectorAll("button:not(#menu)").forEach(b => b.disabled = true);
    try {
      const response = await this._hass.callWS(data
        ? {type:"haushaltsbudget/save", revision:this.state.revision, data}
        : {type:"haushaltsbudget/get"});
      if (this.busy !== pending) return;
      this.state = response;
      dialog.close();
      dialog.replaceChildren();
      this.render();
    } catch (e) {
      if (this.busy !== pending) return;
      if (e.code === "unauthorized" || e.code === "unavailable") {
        this.clearBudget();
        this.$("#error").textContent = e.message || "Kein Zugriff auf das Haushaltsbudget.";
      } else {
        error.textContent = e.message || "Haushaltsbudget nicht erreichbar. Bitte neu laden.";
        if (!this.state) this.$("#view").textContent = "";
      }
    } finally {
      if (this.busy === pending) {
        this.busy = null;
        roundUp.checked = this.state?.data.round_up ?? false;
        roundUp.disabled = !this.state?.can_edit;
        this.shadowRoot.querySelectorAll("button:not(#menu)").forEach(b => b.disabled = false);
      }
    }
  }

  render() {
    const {data:d, result:r} = this.state;
    const editable = this.state.can_edit === true;
    this.$(".round-switch").hidden = !editable;
    this.$("#access-label").hidden = editable;
    const itemTag = editable ? "button" : "div";
    const arrow = editable ? "›" : "";
    const euro = d.round_up ? roundedEuro : exactEuro;
    const names = d.names.map(esc);
    const color = i => tone(i,d.swap_colors);
    const person = i => `<b class="person" data-tone="${color(i)}">${names[i]}</b>`;
    const summary = (label, amount) => `<div class="summary"><span>${label}</span><strong>${euro(amount)}</strong></div>`;
    const row = (label, amounts, format=euro, className="") => `<tr class="${className}"><td>${label}</td>${amounts.map((n,i)=>
      `<td data-tone="${color(i)}">${format(n)}</td>`).join("")}</tr>`;
    const personHeaders = names.map((name,i)=>
      `<th scope="col" class="marked" data-tone="${color(i)}">${name}</th>`).join("");
    const head = `<thead><tr><th>Monatlich</th>${personHeaders}</tr></thead>`;
    const categoryRow = (label, amounts) => `<tr><th scope="row">${label}</th>
      ${amounts.map((amount,i)=>`<td data-tone="${color(i)}"><small aria-hidden="true">${names[i]}</small>${euro(amount)}</td>`).join("")}
      <td>${euro(amounts[0]+amounts[1])}</td></tr>`;
    const extras = d.extras || [];
    const baseTotal = r.basis[0] + r.basis[1];
    const percent = r.basis.map(v => (100*v/(baseTotal || 1)).toLocaleString("de-DE",{maximumFractionDigits:2})+" %");
    const model = (key,title,description) => {
      const split = r[key];
      if (!split) return `<article class="model" id="${key}"><h3>${title}</h3>
        <p class="unavailable">Für diesen Vergleich muss mindestens eine Einnahme für die Aufteilung zählen.</p></article>`;
      const t = split.transfer;
      const direction = t ? `${person(t>0?1:0)} an ${person(t>0?0:1)}` : "Kein Ausgleich";
      return `<article class="model" id="${key}">
        <div><h3>${title}</h3><small>${description}</small></div>
        <div class="transfer"><strong>${euro(Math.abs(t))}</strong><small>${direction}</small></div>
        ${split.free.map((n,i)=>`<div class="remaining" data-tone="${color(i)}"><small class="marked">Übrig für ${names[i]}</small>
          <strong class="${n<0?"negative":""}">${euro(n)}</strong></div>`).join("")}
      </article>`;
    };
    const showShare = key => {
      const {transfer, cost, free} = r[key];
      const direction = transfer
        ? `${person(transfer>0?1:0)} überweist <strong>${euro(Math.abs(transfer))}</strong> an ${person(transfer>0?0:1)}`
        : "Kein Ausgleich nötig";
      const adjustment = n => (n>0 ? "+ " : n<0 ? "− " : "") + euro(Math.abs(n));
      const available = n => n<0 ? `<span class="negative">${euro(n)}</span>` : euro(n);
      modelButtons.forEach(button =>
        button.setAttribute("aria-pressed",String(button.dataset.model===key)));
      this.$("#share-result").innerHTML = `
        <div class="split-direction">${direction}</div>
        <table>${head}<tbody>
          ${row("Einnahmen",r.earnings)}
          ${key==="weighted" && extras.some(x=>!x.include) ? row("Für die Quote berücksichtigt",r.basis) : ""}
          ${row("Persönlich gezahlt",r.personal)}
          ${row("Für beide gezahlt",r.paid)}
          ${row("<strong>Gezahlte Fixkosten</strong>",r.billed)}
          ${row("Ausgleich",[-transfer,transfer],adjustment,"adjustment")}
          ${row("Eigene Kosten danach",cost,euro,"net-cost")}
          ${row("Frei verfügbar",free,available,"available")}
        </tbody></table>
        ${cost.some(n=>n<0) ? "<small>Negative Kosten bedeuten, dass der erhaltene Ausgleich die gezahlten Fixkosten übersteigt.</small>" : ""}`;
    };
    // Nur die Anzeige sortieren. Bearbeiten, Löschen und Monatswerte nutzen den Originalindex.
    const expensesByPayer = names.map(()=>({shared:[],personal:[]}));
    d.expenses.forEach((item,index) => {
      expensesByPayer[item.payer][item.shared ? "shared" : "personal"].push({item,index});
    });
    const expenseGroup = (entries,title,total) => {
      entries.sort(({item:a},{item:b}) =>
        compareCategories(a.category,b.category) ||
        expenseOrder.compare(a.name,b.name));
      return `<div class="expense-group">
        <h4>${title}<strong>${euro(total)}</strong></h4>
        ${entries.map(({item:x,index:i})=>`
        <${itemTag} class="item expense" data-index="${i}" data-tone="${color(x.payer)}">
          <span>${esc(x.name)}</span>
          <strong>${euro(r.monthly[i])}</strong>
          ${badge(x.category)}
          <span class="original">${x.months===1 ? periods[1] : `${euro(x.amount)}<small>${periods[x.months]}</small>`}</span>
          <span aria-hidden="true">${arrow}</span>
        </${itemTag}>`).join("")}
      </div>`;
    };
    this.$("#view").innerHTML = `
      <div class="summaries">
        ${summary("Nettoeinkommen gesamt",r.income)}
        ${summary("Fixkosten im Monat",r.cost)}
        ${summary("Gemeinsame Fixkosten",r.shared)}
        ${r.income ? summary("Frei verfügbar",r.free) : summary("Persönliche Fixkosten",r.cost-r.shared)}
      </div>
      <div class="dashboard">
        <section>
          <h2>Fixkosten pro Monat</h2>
          <div class="payer-grid">${names.map((name,i)=>`
            <article class="payer" data-tone="${color(i)}" aria-labelledby="payer-${i}">
              <div class="payer-head">
                <div><h3 class="marked" id="payer-${i}">${name} zahlt</h3>
                  <strong>${euro(r.billed[i])}</strong></div>
                ${editable ? `<button class="add-expense" data-payer="${i}" aria-label="Posten für ${name} hinzufügen">+ Posten</button>` : ""}
              </div>
              ${expenseGroup(expensesByPayer[i].shared,"Gemeinsame Fixkosten",r.paid[i])}
              ${expenseGroup(expensesByPayer[i].personal,"Persönliche Fixkosten",r.personal[i])}
            </article>`).join("")}</div>
        </section>
        <div class="overview">
          <section>
            <div class="row"><h2>Einnahmen · ${euro(r.income)}</h2>
              ${editable ? '<div class="actions"><button id="people">Namen und Gehälter</button><button id="extra">+ Einnahme</button></div>' : ""}
            </div>
            ${extras.length ? `<table>${head}<tbody>${row("Nettogehalt",d.income)}</tbody></table>
            <div class="items">${extras.map((x,i)=>`
              <${itemTag} class="item extra" data-index="${i}" data-tone="${color(x.recipient)}">
                <span>${esc(x.name)}<small>${person(x.recipient)} · ${x.include?"Zählt für die Einkommensquote":"Ohne Einfluss auf die Einkommensquote"}</small></span>
                <span class="original">${euro(x.amount)}<small>${periods[x.months]}</small></span>
                <strong>${euro(r.extra_monthly[i])}<small>pro Monat</small></strong><span aria-hidden="true">${arrow}</span>
              </${itemTag}>`).join("")}</div>` : ""}
          </section>
          <section class="compare" aria-live="polite">
            <h2>Monatlicher Ausgleich</h2>
            <div class="columns"><span>Aufteilung</span><span>Überweisung</span>
              ${names.map((name,i)=>`<span class="person marked" data-tone="${color(i)}">Übrig für ${name}</span>`).join("")}</div>
            ${model("equal","50:50","Gemeinsame Kosten je zur Hälfte")}
            ${model("weighted","Nach Einkommen",`${person(0)} ${percent[0]} · ${person(1)} ${percent[1]}`)}
            ${model("balanced","Gleich viel übrig","Alle Einnahmen und Fixkosten")}
            <div class="before"><strong>Vor der Überweisung</strong>
              ${names.map((name,i)=>`<span data-tone="${color(i)}">${name} <strong class="${r.before[i]<0?"negative":""}">${euro(r.before[i])}</strong></span>`).join("")}
            </div>
          </section>
          <section id="shares">
            <h2>Wer zahlt was?</h2>
            <div class="split-options" role="group" aria-label="Aufteilung">
              <button data-model="equal">50:50</button>
              ${r.weighted ? '<button data-model="weighted">Nach Einkommen</button>' : ""}
              <button data-model="balanced">Gleich viel übrig</button>
            </div>
            <div id="share-result" aria-live="polite"></div>
          </section>
          <section id="categories">
            <h2>Monatliche Kosten nach Kategorie</h2>
            <table class="breakdown" aria-label="Monatliche Fixkosten vor dem Ausgleich">
              <thead><tr><th scope="col">Kategorie</th>${personHeaders}<th scope="col">Gesamt</th></tr></thead>
              <tbody>${Object.entries(r.by_category).map(([key,amounts])=>
                categoryRow(badge(key, {subscription:"Abos",insurance:"Versicherungen"}[key]),amounts)
              ).join("")}</tbody>
              <tfoot>${categoryRow("Summe",r.billed)}</tfoot>
            </table>
          </section>
        </div>
      </div>`;
    const modelButtons = this.shadowRoot.querySelectorAll(".split-options button");
    const selected = this.selectedModel ?? "weighted";
    showShare(r[selected] ? selected : "equal");
    modelButtons.forEach(button => {
      button.onclick = () => {
        this.selectedModel = button.dataset.model;
        showShare(this.selectedModel);
      };
    });
    if (!editable) return;
    this.$("#people").onclick = () => this.edit("people");
    this.shadowRoot.querySelectorAll(".add-expense").forEach(button => {
      button.onclick = () => this.edit("expense", undefined, Number(button.dataset.payer));
    });
    this.$("#extra").onclick = () => this.edit("extra");
    this.shadowRoot.querySelectorAll(".item").forEach(button => {
      button.onclick = () => this.edit(button.classList.contains("extra")?"extra":"expense", Number(button.dataset.index));
    });
  }

  edit(kind, index, payer=0) {
    if (!this.state?.can_edit) return;
    const d = this.state.data;
    const dialog = this.$("dialog");
    const people = kind === "people";
    let swapped = d.swap_colors ?? false;
    const extra = kind === "extra";
    const key = extra ? "extras" : "expenses";
    const items = d[key] || [];
    const editing = index !== undefined;
    const x = items[index] || {name:"", months:1, payer, shared:true, category:"other",recipient:0,include:true};
    const text = (key,label,value,money=false) => `<label>${label}
      <input required name="${key}" maxlength="${money?10:80}" ${money?'inputmode="decimal" placeholder="0,00"':""}
        value="${esc(value)}"></label>`;
    const select = (key,label,options,value) => `<label>${label}<select name="${key}">
      ${Object.entries(options).map(([v,name])=>`<option value="${v}" ${String(value)===v?"selected":""}>${esc(name)}</option>`).join("")}
      </select></label>`;
    const heading = people ? "Namen und Gehälter"
      : extra ? (editing ? "Einnahme bearbeiten" : "Weitere Einnahme")
      : editing ? "Fixkosten bearbeiten" : "Neuer Fixkostenposten";
    const assignment = extra ? `
        ${select("recipient","Wer erhält das Geld?",d.names,x.recipient)}
        <label class="check"><input type="checkbox" name="include" ${x.include?"checked":""}>
          Bei der Aufteilung nach Einkommen berücksichtigen</label>
        <small>Bei „Gleich viel übrig“ und im verfügbaren Budget zählt die Einnahme immer.</small>` : `
        <div class="fields">${select("payer","Wer zahlt?",d.names,x.payer)}
        ${select("shared","Kostenart",{yes:"Gemeinsam",no:"Persönlich"},x.shared?"yes":"no")}</div>
        ${select("category","Kategorie",categoryOptions,x.category)}`;
    dialog.innerHTML = `<form autocomplete="off">
      <h2 id="heading">${heading}</h2>
      ${people ? d.names.map((name,i)=>`<div class="fields" data-tone="${tone(i,swapped)}">
        ${text("name"+i,`<span class="person marked">Person ${i+1}</span>`,name)}
        ${text("net"+i,"Nettogehalt im Monat (€)",editAmount(d.income[i]),true)}</div>`).join("")
        + '<button id="swap" type="button">Farben tauschen</button>' : `
        ${text("name","Bezeichnung",x.name)}
        <div class="fields">${text("amount",extra?"Nettobetrag (€)":"Rechnungsbetrag (€)",editing?editAmount(x.amount):"",true)}
        ${select("months","Zahlungsintervall",periods,x.months)}</div>
        <output aria-live="polite"></output>
        ${assignment}`}
      <p role="alert" id="formError"></p>
      <div class="actions">
        ${editing ? '<button class="danger" type="button" id="delete">Löschen</button>' : ""}
        <button type="button" id="cancel">Abbrechen</button>
        <button class="primary" type="submit">Speichern</button>
      </div></form>`;
    const form = this.$("form");
    this.$("#cancel").onclick = () => dialog.close();
    dialog.oncancel = e => { if (this.busy) e.preventDefault(); };
    if (editing) this.$("#delete").onclick = () => {
      if (!window.confirm("„"+x.name+"“ löschen?")) return;
      this.request({...d, [key]:items.filter((_,i)=>i!==index)});
    };
    if (people) {
      this.$("#swap").onclick = () => {
        swapped = !swapped;
        form.querySelectorAll(".fields").forEach((el,i) => { el.dataset.tone = tone(i,swapped); });
      };
    } else {
      const owner = form.elements[extra ? "recipient" : "payer"];
      owner.onchange = () => { owner.dataset.tone = tone(Number(owner.value),swapped); };
      owner.onchange();
      if (!extra) {
        const category = form.elements.category;
        category.onchange = () => { category.dataset.category = category.value; };
        category.onchange();
      }
      form.oninput = () => {
        const output = this.$("output");
        try {
          const amount = readAmount(form.elements.amount.value);
          output.textContent = exactEuro(Math.round(amount/Number(form.elements.months.value)))+" pro Monat";
        } catch { output.textContent = "Monatsbetrag wird automatisch berechnet."; }
      };
      form.oninput();
    }
    form.onsubmit = event => {
      event.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      try {
        if (people) {
          const updated = {...d, names:[f.name0.trim(),f.name1.trim()], income:[readAmount(f.net0),readAmount(f.net1)]};
          if (swapped) updated.swap_colors = true;
          else delete updated.swap_colors;
          this.request(updated);
        } else {
          const updated = [...items];
          const details = extra ? {recipient:Number(f.recipient),include:f.include==="on"}
            : {shared:f.shared==="yes", payer:Number(f.payer), category:f.category};
          updated[index ?? updated.length] = {name:f.name.trim(), amount:readAmount(f.amount),
            months:Number(f.months), ...details};
          this.request({...d, [key]:updated});
        }
      } catch(e) { this.$("#formError").textContent = e.message; }
    };
    dialog.showModal();
  }
}

if (!customElements.get("haushaltsbudget-panel")) customElements.define("haushaltsbudget-panel", BudgetPanel);
