const currency = new Intl.NumberFormat("de-DE", {style: "currency", currency: "EUR"});
const euro = cents => currency.format(cents / 100);
const editAmount = cents => (cents / 100).toFixed(2).replace(".", ",");
const periods = {1:"Monatlich", 3:"Vierteljährlich", 6:"Halbjährlich", 12:"Jährlich"};
const categories = {
  other:"Sonstiges", home:"Wohnung", car:"Auto", food:"Familienbedarf", subscription:"Abo"
};
const familyHint = "Lebensmittel, Kind & Haustier";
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
    --accent:var(--primary-color,#007eab);--dim:var(--secondary-text-color,#546675)}
  *{box-sizing:border-box}main{max-width:1040px;margin:auto;padding:20px 20px 60px}
  header,.row,.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  header{min-height:60px;padding:6px 16px;background:var(--paper);border-bottom:1px solid var(--line)}
  .row{justify-content:space-between}.actions{justify-content:flex-end}
  h1,h2,p{margin:0}h1{font-size:20px;font-weight:500;flex:1}h2{font-size:18px;font-weight:550}
  button,input,select{font:inherit;color:inherit;min-height:42px}
  button{cursor:pointer;background:transparent;border:1px solid var(--line);border-radius:22px;padding:7px 15px}
  button:hover{background:color-mix(in srgb,var(--accent) 10%,transparent)}
  button.primary{background:var(--accent);color:var(--text-primary-color,#fff);border-color:transparent}
  button:disabled{opacity:.55;cursor:wait}button.icon{padding:7px;border:0}
  section,.summary{padding:20px;border-radius:16px;background:var(--paper);border:1px solid var(--line)}
  section{margin-top:16px}.summaries{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .summary:last-child{background:color-mix(in srgb,var(--accent) 10%,var(--paper))}
  .summary strong{font-size:clamp(20px,3vw,30px);display:block;font-weight:550}
  .summary,td,strong,output{font-variant-numeric:tabular-nums}
  small,.note,.summary span{color:var(--dim);font-size:14px}small{display:block}
  table{width:100%;border-collapse:collapse;margin:12px 0}
  td,th{text-align:right;padding:9px 0 9px 10px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
  th{font-weight:500;color:var(--dim)}td:first-child,th:first-child{text-align:left;padding-left:0;width:40%}
  td:not(:first-child),th:not(:first-child){width:30%}
  .compare{container-type:inline-size}
  .model,.columns,.before{display:grid;grid-template-columns:1.35fr 1.15fr 1fr 1fr;gap:12px;align-items:center}
  .model{padding:14px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
  .columns{padding:14px 0 8px;color:var(--dim);font-size:14px}
  .model>*{min-width:0}.model h3{margin:0;font-size:16px;font-weight:550}
  .remaining,.columns span:nth-last-child(-n+2){text-align:right}
  .remaining strong{font-size:17px;font-weight:550}
  .remaining small{display:none}.negative{color:var(--error-color,#b22222)}
  .unavailable{grid-column:2/-1;color:var(--dim)}
  .before{padding:12px 0;background:color-mix(in srgb,var(--accent) 7%,var(--paper));border-radius:10px}
  .before>strong{grid-column:span 2;padding-left:12px}.before span{text-align:right}
  .before span:last-child{padding-right:12px}
  @container (max-width:660px){
    .columns{display:none}
    .model,.before{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start}
    .before{font-size:14px}.before span{padding-left:12px;text-align:left}
    .before span:last-child{text-align:right;padding-left:0}.before span strong{display:block}
    .model:first-of-type{margin-top:12px}
    .model h3,.remaining strong{font-size:15px}.model small{font-size:13px}
    .remaining small{display:block}.remaining:nth-child(3){text-align:left}
    .transfer{text-align:right}.unavailable{grid-column:1/-1}
  }
  .item{width:100%;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto 18px;
    align-items:center;text-align:left;gap:12px;overflow-wrap:anywhere;
    padding:13px 0;border:0;border-bottom:1px solid var(--line);border-radius:0}
  .item strong{text-align:right}.items{margin:10px 0}.item:last-child{border:0}
  .item span:last-child{text-align:center}.item .original{text-align:right}
  details{margin-top:12px}summary{cursor:pointer;min-height:35px;padding-top:6px}
  details .row{padding:7px 0}details .row span{flex:1;min-width:130px}
  small[hidden]{display:none}
  dialog{background:var(--paper);color:inherit;border:0;border-radius:18px;width:min(460px,94%);padding:22px}
  dialog::backdrop{background:rgb(0 0 0/.45)}form{display:grid;gap:14px}
  label{display:grid;gap:5px;min-width:0}input,select{border:1px solid var(--line);border-radius:8px;
    background:var(--paper);padding:8px;width:100%;min-width:0;font-size:16px}
  .fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .check{display:flex;align-items:center;gap:10px;cursor:pointer}
  .check input{width:20px;height:20px;min-height:20px;flex-shrink:0;accent-color:var(--accent)}
  .danger,[role=alert]{color:var(--error-color,#b22222)}.danger{margin-right:auto}
  [role=alert]:not(:empty){padding:12px 0}.empty{padding:20px 0 6px}
  @media(max-width:620px){
    main{padding:12px 10px 48px}section,.summary{padding:13px}
    .summaries{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .summary:last-child{grid-column:span 2}.summary strong{font-size:clamp(16px,4.7vw,22px)}
    .item{grid-template-columns:minmax(0,1fr) auto 16px;gap:4px 7px}
    .item .original{grid-row:2;grid-column:1/3;text-align:left;font-size:13px;color:var(--dim)}
    .item .original small{display:inline;margin-left:6px}.item strong{grid-column:2;grid-row:1}
    .item span:last-child{grid-column:3;grid-row:1}td,th{font-size:13px;padding:9px 0 9px 4px}
    header{padding:6px;gap:4px}h1{font-size:17px}button{padding:8px 11px;font-size:14px}
    .fields{grid-template-columns:1fr}dialog{padding:16px}
  }
`;

class BudgetPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML = `<style>${styles}</style>
      <header><button class="icon" id="menu" aria-label="Menü öffnen">☰</button>
      <h1>Haushaltsbudget</h1><button id="refresh">Neu laden</button></header>
      <main><p id="error" role="alert"></p><div id="view">Budget wird geladen …</div></main>
      <dialog aria-labelledby="heading"></dialog>`;
    this.$("#menu").onclick = () => this.dispatchEvent(
      new CustomEvent("hass-toggle-menu",{bubbles:true, composed:true}));
    this.$("#refresh").onclick = () => this.request();
  }

  $(query) { return this.shadowRoot.querySelector(query); }

  set hass(value) {
    const changed = this._hass?.connection !== value?.connection;
    this._hass = value;
    if (value && (changed || !this.started)) {
      this.started = true;
      this.request();
    }
  }

  async request(data) {
    if (this.busy) return;
    this.busy = true;
    const dialog = this.$("dialog");
    const error = this.$(dialog.open ? "#formError" : "#error");
    error.textContent = "";
    this.shadowRoot.querySelectorAll("button").forEach(b => b.disabled = true);
    try {
      const response = await this._hass.callWS(data
        ? {type:"haushaltsbudget/save", revision:this.state.revision, data}
        : {type:"haushaltsbudget/get"});
      this.state = response;
      dialog.close();
      this.render();
    } catch (e) {
      error.textContent = e.message || "Haushaltsbudget nicht erreichbar. Bitte neu laden.";
      if (!this.state) this.$("#view").textContent = "";
    } finally {
      this.busy = false;
      this.shadowRoot.querySelectorAll("button").forEach(b => b.disabled = false);
    }
  }

  render() {
    const {data:d, result:r} = this.state;
    const names = d.names.map(esc);
    const summary = (label, amount) => `<div class="summary"><span>${label}</span><strong>${euro(amount)}</strong></div>`;
    const row = (label, amounts) => `<tr><td>${label}</td>${amounts.map(n=>`<td>${euro(n)}</td>`).join("")}</tr>`;
    const head = `<thead><tr><th>Monatlich</th><th>${names[0]}</th><th>${names[1]}</th></tr></thead>`;
    const extras = d.extras || [];
    const baseTotal = r.basis[0] + r.basis[1];
    const percent = r.basis.map(v => (100*v/(baseTotal || 1)).toLocaleString("de-DE",{maximumFractionDigits:2})+" %");
    const model = (key,title,description) => {
      const split = r[key];
      if (!split) return `<article class="model" id="${key}"><h3>${title}</h3>
        <p class="unavailable">Für diesen Vergleich muss mindestens eine Einnahme für die Aufteilung zählen.</p></article>`;
      const t = split.transfer;
      const direction = t ? `${names[t>0?1:0]} an ${names[t>0?0:1]}` : "Kein Ausgleich";
      return `<article class="model" id="${key}">
        <div><h3>${title}</h3><small>${description}</small></div>
        <div class="transfer"><strong>${euro(Math.abs(t))}</strong><small>${direction}</small></div>
        ${split.free.map((n,i)=>`<div class="remaining"><small>Übrig für ${names[i]}</small>
          <strong class="${n<0?"negative":""}">${euro(n)}</strong></div>`).join("")}
      </article>`;
    };
    const infoOpen = this.$("#categories")?.open;
    const sharesOpen = this.$("#shares")?.open;
    this.$("#view").innerHTML = `
      <div class="summaries">${summary("Fixkosten im Monat",r.cost)}${summary("Davon gemeinsam",r.shared)}${r.income ? summary("Frei verfügbar",r.free) : summary("Davon persönlich",r.cost-r.shared)}</div>
      <section class="compare" aria-live="polite">
        <h2>Monatlicher Ausgleich</h2>
        <div class="columns"><span>Aufteilung</span><span>Überweisung</span>
          <span>Übrig für ${names[0]}</span><span>Übrig für ${names[1]}</span></div>
        ${model("equal","50:50","Gemeinsame Kosten je zur Hälfte")}
        ${model("weighted","Nach Einkommen",`${names[0]} ${percent[0]} · ${names[1]} ${percent[1]}`)}
        ${model("balanced","Gleich viel übrig","Alle Einnahmen und Fixkosten")}
        ${r.balanced.free[0] !== r.balanced.free[1] ? '<small>Bei „Gleich viel übrig“ bleibt ein Cent Unterschied.</small>' : ""}
        <div class="before"><strong>Vor der Überweisung</strong>
          ${names.map((name,i)=>`<span>${name} <strong>${euro(r.before[i])}</strong></span>`).join("")}
        </div>
      </section>
      <section>
        <h2>Wer zahlt was?</h2>
        <table>${head}<tbody>${row("Einnahmen gesamt",r.earnings)}
          ${extras.some(x=>!x.include) ? row("Für die Quote berücksichtigt",r.basis) : ""}
          ${row("Persönliche Fixkosten",r.personal)}
          ${row("Gemeinsame Fixkosten",r.paid)}
          ${row("<strong>Zahlt insgesamt</strong>",r.billed)}
        </tbody></table>
        <details id="shares" ${sharesOpen?"open":""}><summary>Kosten nach dem Ausgleich</summary>
          <table>${head}<tbody>${row("50:50",r.equal.cost)}
            ${r.weighted ? row("Nach Einkommen",r.weighted.cost) : ""}
            ${row("Gleich viel übrig",r.balanced.cost)}
          </tbody></table>
          <small>Ein negativer Betrag bedeutet, dass die Person mehr erhält, als sie an Fixkosten zahlt.</small>
        </details>
        <details id="categories" ${infoOpen?"open":""}><summary>Monatliche Kosten nach Kategorie</summary>
          <table>${head}<tbody>${row("Auto",r.car)}</tbody></table>
          <div class="row"><span>Wohnung</span><strong>${euro(r.home)}</strong></div>
          <div class="row"><span>Familienbedarf<small>${esc(familyHint)}</small></span><strong>${euro(r.food)}</strong></div>
          <div class="row"><span>Abos</span><strong>${euro(r.subscription)}</strong></div>
        </details>
      </section>
      <section>
        <div class="row"><h2>Einnahmen · ${euro(r.income)}</h2>
          <div class="actions"><button id="people">Namen und Gehälter</button><button id="extra">+ Einnahme</button></div>
        </div>
        ${extras.length ? `<table>${head}<tbody>${row("Nettogehalt",d.income)}</tbody></table>
        <div class="items">${extras.map((x,i)=>`
          <button class="item extra" data-index="${i}">
            <span>${esc(x.name)}<small>${names[x.recipient]} · ${x.include?"Zählt für die Einkommensquote":"Ohne Einfluss auf die Einkommensquote"}</small></span>
            <span class="original">${euro(x.amount)}<small>${periods[x.months]}</small></span>
            <strong>${euro(r.extra_monthly[i])}<small>pro Monat</small></strong><span>›</span>
          </button>`).join("")}</div>` : ""}
      </section>
      <section>
        <div class="row"><h2>Fixkosten</h2><button class="primary" id="add">+ Posten</button></div>
        <div class="items">${d.expenses.map((x,i)=>`
          <button class="item" data-index="${i}">
            <span>${esc(x.name)}<small>${names[x.payer]} zahlt · ${x.shared?"Gemeinsam":"Persönlich"} · ${esc(categories[x.category])}</small></span>
            <span class="original">${euro(x.amount)}<small>${periods[x.months]}</small></span>
            <strong>${euro(r.monthly[i])}<small>pro Monat</small></strong><span>›</span>
          </button>`).join("") || '<p class="empty">Noch keine Kosten eingetragen.</p>'}</div>
        <div class="note">Die Gesamtsumme berücksichtigt auch Bruchteile eines Cents.</div>
      </section>`;
    this.$("#people").onclick = () => this.edit("people");
    this.$("#add").onclick = () => this.edit("expense");
    this.$("#extra").onclick = () => this.edit("extra");
    this.shadowRoot.querySelectorAll(".item").forEach(button => {
      button.onclick = () => this.edit(button.classList.contains("extra")?"extra":"expense", Number(button.dataset.index));
    });
  }

  edit(kind, index) {
    const d = this.state.data;
    const dialog = this.$("dialog");
    const people = kind === "people";
    const extra = kind === "extra";
    const key = extra ? "extras" : "expenses";
    const items = d[key] || [];
    const editing = index !== undefined;
    const x = items[index] || {name:"", months:1, payer:0, shared:true, category:"other",recipient:0,include:true};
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
        ${select("category","Kategorie",categories,x.category)}
        <small id="familyHint" hidden>${esc(familyHint)}</small>`;
    dialog.innerHTML = `<form autocomplete="off">
      <h2 id="heading">${heading}</h2>
      ${people ? d.names.map((name,i)=>`<div class="fields">
        ${text("name"+i,"Person "+(i+1),name)}
        ${text("net"+i,"Nettogehalt im Monat (€)",editAmount(d.income[i]),true)}</div>`).join("") : `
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
    if (!people) {
      if (!extra) {
        const category = form.elements.category;
        category.onchange = () => { this.$("#familyHint").hidden = category.value !== "food"; };
        category.onchange();
      }
      form.oninput = () => {
        const output = this.$("output");
        try {
          const amount = readAmount(form.elements.amount.value);
          output.textContent = euro(Math.round(amount/Number(form.elements.months.value)))+" pro Monat";
        } catch { output.textContent = "Monatsbetrag wird automatisch berechnet."; }
      };
      form.oninput();
    }
    form.onsubmit = event => {
      event.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      try {
        if (people) {
          this.request({...d, names:[f.name0.trim(),f.name1.trim()], income:[readAmount(f.net0),readAmount(f.net1)]});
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
