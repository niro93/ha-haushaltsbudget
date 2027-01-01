// Lokaler Browser-Test mit simuliertem HA-Transport und echter Python-Berechnung.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || "msedge",headless:true});
  try {
    const page = await browser.newPage({viewport:{width:980,height:850}});
    const errors = [];
    page.on("pageerror", e=>errors.push(String(e)));
    let data = {names:["Person 1","Person 2"],income:[0,0],expenses:[]}, revision=0;
    let failSave = false, canEdit = true;
    await page.exposeFunction("request",msg=>{
      if(msg.type==="haushaltsbudget/save"){
        assert(canEdit,"Lesekonto hat einen Schreibbefehl gesendet");
        if(failSave) throw new Error("Speichern fehlgeschlagen");
        assert.equal(msg.revision,revision++);
        data=msg.data;
      } else assert.equal(msg.type,"haushaltsbudget/get");
      const result = JSON.parse(execFileSync(process.env.PYTHON || "python",
        ["-B",path.join(__dirname,"test_budget.py"),"--calculate"],{input:JSON.stringify(data)}));
      return {data,result,revision,can_edit:canEdit};
    });
    page.setDefaultTimeout(4500);
    await page.setContent('<style>body{margin:0;height:100vh}</style><haushaltsbudget-panel></haushaltsbudget-panel>');
    await page.addScriptTag({path:path.resolve(__dirname,"../custom_components/haushaltsbudget/panel.js")});
    const theme = dark => page.evaluate(darkMode=>{
      const host = document.querySelector("haushaltsbudget-panel");
      host.style.cssText = darkMode ? [
        "--primary-background-color:#111518", "--card-background-color:#202427",
        "--primary-text-color:#f1f3f5", "--secondary-text-color:#b9c3cf", "--divider-color:#3e464d"
      ].join(";") : "";
      host.hass={callWS:window.request,themes:{darkMode}};
    },dark);
    await theme(false);
    const el = s=>page.locator(s);
    const addExpense = payer => el('.add-expense[data-payer="'+payer+'"]').click();
    const tones = selector=>el(selector).evaluateAll(els=>els.map(e=>e.dataset.tone));
    const [first="Alex",second="Sam"] = process.argv.slice(2);
    async function submit(){
      await el('button[type=submit]').click();
      await el("dialog").waitFor({state:"hidden"});
    }
    await el("#people").waitFor();
    assert(await el("#shares + section#categories > table").isVisible());
    assert.equal(await el("#categories summary").count(),0);
    const roundUp = page.getByRole("switch",{name:"Auf volle Euro aufrunden"});
    assert.equal(await roundUp.isChecked(),false);
    assert.deepEqual(await el("header button:visible").allTextContents(),["Neu laden"]);
    const menu = el("#menu");
    const setNarrow = narrow => el("haushaltsbudget-panel").evaluate((host,value)=>host.narrow=value,narrow);
    await page.evaluate(()=>{
      window.menuToggles = 0;
      document.addEventListener("hass-toggle-menu",event=>{
        if(event.composed) window.menuToggles++;
      });
    });
    await page.setViewportSize({width:375,height:850});
    assert(await menu.isVisible());
    await setNarrow(false);
    assert(await menu.isHidden());
    await page.setViewportSize({width:980,height:850});
    const categoryValues = key => el(key ? '#categories tr:has([data-category="'+key+'"]) td' : "#categories tfoot td")
      .evaluateAll(cells=>cells.map(c=>c.lastChild.textContent.trim().split(/\s/)[0]));
    assert.match(await el("#weighted").innerText(),/mindestens eine Einnahme/);
    assert.match(await el("#balanced .transfer").innerText(),/Kein Ausgleich/);
    const option = key => el('.split-options [data-model="'+key+'"]');
    const shareValues = row => el("#share-result ."+row+" td[data-tone]").allTextContents();
    assert.equal(await option("weighted").count(),0);
    assert.equal(await option("equal").getAttribute("aria-pressed"),"true");
    assert.equal(await el(".split-direction").innerText(),"Kein Ausgleich nötig");
    assert.deepEqual(await shareValues("adjustment"),["0,00 €","0,00 €"]);
    await el("#people").click();
    for(const [key,value] of Object.entries({name0:first,name1:second,net0:"3000",net1:"2000"}))
      await el('[name='+key+']').fill(value);
    await submit();
    const subtotals = () => el(".expense-group h4 strong").allTextContents();
    assert.deepEqual(await subtotals(),Array(4).fill("0,00 €"));
    await addExpense(0);
    const categoryLabels = ["Abo","Auto","Familienbedarf","Sonstiges","Versicherung","Vorsorge","Wohnung"];
    assert.deepEqual(await el("[name=category] option").allTextContents(),categoryLabels);
    assert.equal(await el("[name=category]").inputValue(),"other");
    await el("[name=name]").fill("Autoversicherung");
    await el("[name=amount]").fill("1200,00");
    await el("[name=months]").selectOption("12");
    await el("[name=shared]").selectOption("no");
    await el("[name=category]").selectOption("car");
    assert.match(await el("output").innerText(),/100,00/);
    await submit();
    await addExpense(0);
    await el("[name=name]").fill("Miete");
    await el("[name=amount]").fill("1200");
    await el("[name=category]").selectOption("home");
    await submit();
    assert.match(await el("#equal .transfer").innerText(),/600,00/);
    assert.equal(await el("#equal .transfer small").innerText(),second+" an "+first);
    assert.match(await el("#weighted .transfer").innerText(),/480,00/);
    assert.match(await el(".summary").first().innerText(),/5\.000,00/);
    assert.match(await el("#balanced .transfer").innerText(),/150,00/);
    await el("#extra").click();
    await el("[name=name]").fill("Kindergeld");
    await el("[name=amount]").fill("250");
    await el("[name=recipient]").selectOption("1");
    await submit();
    assert.match(await el("#weighted .transfer").innerText(),/514,29/);
    assert.match(await el("#balanced .transfer").innerText(),/275,00/);
    await el(".extra").click();
    await el("[name=include]").uncheck();
    await submit();
    assert.match(await el("#weighted .transfer").innerText(),/480,00/);
    assert.match(await el("#balanced .transfer").innerText(),/275,00/);
    assert.match(await el(".before").innerText(),/1\.700,00/);
    assert.match(await el(".summary").last().innerText(),/3.950,00/);
    assert.match(await el(".summary").first().innerText(),/Nettoeinkommen gesamt\s+5\.250,00/);
    assert.deepEqual(await tones("#weighted .remaining"),["blue","green"]);
    assert.deepEqual(await tones("#equal .transfer .person"),["green","blue"]);
    assert.deepEqual(await tones(".expense"),["blue","blue"]);
    assert.deepEqual(await tones(".extra"),["green"]);
    assert.deepEqual(await tones(".before span"),["blue","green"]);
    assert.deepEqual(await tones("#share-result th[data-tone]"),["blue","green"]);
    assert.equal(await option("weighted").getAttribute("aria-pressed"),"true");
    assert.match(await el("#share-result").innerText(),/Für die Quote berücksichtigt/);
    const beforeSelection = revision;
    for (const [mode,adjustment,cost,free] of [
      ["equal",600,["700,00 €","600,00 €"],["2.300,00 €","1.650,00 €"]],
      ["balanced",275,["1.025,00 €","275,00 €"],["1.975,00 €","1.975,00 €"]],
      ["weighted",480,["820,00 €","480,00 €"],["2.180,00 €","1.770,00 €"]]
    ]) {
      await option(mode).click();
      assert.equal(await el(".split-options [aria-pressed=true]").getAttribute("data-model"),mode);
      assert.deepEqual(await shareValues("adjustment"),["− "+adjustment+",00 €","+ "+adjustment+",00 €"]);
      assert.deepEqual(await shareValues("net-cost"),cost);
      assert.deepEqual(await shareValues("available"),free);
      assert.equal(await el(".split-direction").textContent(),second+" überweist "+adjustment+",00 € an "+first);
    }
    assert.equal(revision,beforeSelection);
    const sample = JSON.parse(JSON.stringify(data));
    for(const width of [1480,1200,980,375,320]){
      await page.setViewportSize({width,height:width<500?2040:1650});
      assert(await el("main").evaluate(e=>e.scrollWidth<=e.clientWidth));
      for (const [mode,amounts] of Object.entries({
        equal:["2.300,00","1.650,00"], weighted:["2.180,00","1.770,00"], balanced:["1.975,00","1.975,00"]
      })) {
        const values = el("#"+mode+" .remaining strong");
        assert.deepEqual((await values.allTextContents()).map(s=>s.split(/\s/)[0]),amounts);
        assert(await el("#"+mode+" .transfer").isVisible());
      }
      const colors=[];
      for (const dark of [false,true]) {
        await theme(dark);
        const palette = await el("#equal .remaining strong").evaluateAll(els=>els.map(e=>getComputedStyle(e).color));
        assert.notEqual(palette[0],palette[1]);
        colors.push(palette);
      }
      assert.notDeepEqual(colors[0],colors[1]);
      await theme(false);
    }
    const original = JSON.stringify(data);
    await el("#people").click();
    await el("#swap").click();
    assert.deepEqual(await tones("dialog .fields"),["green","blue"]);
    await el("#cancel").click();
    assert.deepEqual(await tones("#equal .remaining"),["blue","green"]);
    await el("#people").click();
    await el("#swap").click();
    await submit();
    assert.deepEqual(data,{...JSON.parse(original),swap_colors:true});
    assert.deepEqual(await tones(".expense"),["green","green"]);
    assert.deepEqual(await tones(".extra"),["blue"]);
    assert.deepEqual(await tones("#weighted .remaining"),["green","blue"]);
    assert.deepEqual(await tones("#equal .transfer .person"),["blue","green"]);
    assert.deepEqual(await tones("#share-result th[data-tone]"),["green","blue"]);
    await el("#people").click();
    await el("#swap").click();
    await submit();
    assert.deepEqual(data,JSON.parse(original));
    const car = el(".expense").filter({hasText:"Autoversicherung"});
    await car.click();
    assert.equal(await el("[name=months]").inputValue(),"12");
    await el("[name=amount]").fill("600");
    await el("[name=category]").selectOption({label:"Versicherung"});
    assert.equal(await el("[name=category]").getAttribute("data-category"),"insurance");
    await submit();
    assert.deepEqual(await categoryValues("insurance"),["50,00","0,00","50,00"]);
    assert.match(await car.innerText(),/50,00/);
    await car.click();
    assert.deepEqual(await el("[name=category] option").allTextContents(),categoryLabels);
    assert.equal(await el("[name=category]").inputValue(),"insurance");
    await el("[name=category]").selectOption({label:"Vorsorge"});
    await submit();
    assert.deepEqual(await categoryValues("insurance"),["0,00","0,00","0,00"]);
    assert.deepEqual(await categoryValues("provision"),["50,00","0,00","50,00"]);
    assert.equal(await car.locator(".category").innerText(),"Vorsorge");
    await car.click();
    assert.equal(await el("[name=category]").inputValue(),"provision");
    page.once("dialog", dialog=>dialog.accept());
    await el("#delete").click();
    await el("dialog").waitFor({state:"hidden"});
    assert.equal(await el(".item:not(.extra)").count(),1);
    assert.equal(data.expenses[0].name,"Miete");
    await el(".extra").click();
    page.once("dialog", dialog=>dialog.accept());
    await el("#delete").click();
    await el("dialog").waitFor({state:"hidden"});
    assert.equal(await el(".extra").count(),0);
    await addExpense(1);
    assert.equal(await el("[name=payer]").inputValue(),"1");
    await el("[name=name]").fill("Windeln");
    await el("[name=amount]").fill("35");
    assert.deepEqual(await tones("[name=payer]"),["green"]);
    await el("[name=payer]").selectOption("0");
    await el("[name=category]").selectOption("food");
    assert.equal(await el("[name=category]").getAttribute("data-category"),"food");
    assert.doesNotMatch(await el("dialog").innerText(),/Lebensmittel, Kind/);
    await submit();
    await addExpense(0);
    await el("[name=name]").fill("Streaming");
    await el("[name=amount]").fill("120");
    await el("[name=months]").selectOption("12");
    await el("[name=category]").selectOption({label:"Abo"});
    await submit();
    await option("balanced").click();
    assert.deepEqual(await categoryValues("food"),["35,00","0,00","35,00"]);
    assert.deepEqual(await categoryValues("subscription"),["10,00","0,00","10,00"]);
    assert(await el("main").evaluate(e=>e.scrollWidth<=e.clientWidth));
    await el(".item").filter({hasText:"Windeln"}).click();
    assert.equal(await el("[name=category]").inputValue(),"food");
    assert.doesNotMatch(await el("dialog").innerText(),/Lebensmittel, Kind/);
    await el("#cancel").click();
    await el(".item").filter({hasText:"Miete"}).click();
    await el("[name=amount]").fill("600");
    await submit();
    assert.equal(await el("#equal .transfer small").innerText(),second+" an "+first);
    assert.match(await el("#balanced .transfer").innerText(),/177,50/);
    assert.equal(await el("#balanced .transfer small").innerText(),first+" an "+second);
    assert.deepEqual(await tones("#balanced .transfer .person"),["blue","green"]);
    assert.equal(await option("balanced").getAttribute("aria-pressed"),"true");
    assert.deepEqual(await shareValues("adjustment"),["+ 177,50 €","− 177,50 €"]);
    assert.deepEqual(await shareValues("net-cost"),["822,50 €","-177,50 €"]);
    assert.equal(await el(".split-direction").textContent(),first+" überweist 177,50 € an "+second);
    assert.match(await el("#share-result small").innerText(),/Negative Kosten/);
    await el(".item").filter({hasText:"Miete"}).click();
    await el("[name=amount]").fill("600,01");
    await submit();
    assert.doesNotMatch(await el("main").innerText(),/Cent Unterschied|Bruchteile eines Cents/);
    await option("weighted").click();
    assert(await el("#categories table").isVisible());
    data=sample;
    data.expenses.push(
      {name:"Wocheneinkäufe",payer:1,shared:true,amount:40000,months:1,category:"food"},
      {name:"Streaming",payer:0,shared:true,amount:12000,months:12,category:"subscription"},
      {name:"Hausratversicherung",payer:1,shared:true,amount:9000,months:12,category:"insurance"},
      {name:"Vereinsbeitrag",payer:1,shared:false,amount:4500,months:3,category:"other"},
      {name:"Musik",payer:0,shared:true,amount:499,months:1,category:"subscription"}
    );
    await el("#refresh").click();
    await el(".expense [data-category=other]").waitFor();
    assert(await el("#categories table").isVisible());
    assert.equal(await el("#categories tbody tr").count(),categoryLabels.length);
    assert.deepEqual(await el("#categories thead th").allTextContents(),["Kategorie",first,second,"Gesamt"]);
    assert.deepEqual(await categoryValues("car"),["100,00","0,00","100,00"]);
    assert.deepEqual(await categoryValues("home"),["1.200,00","0,00","1.200,00"]);
    assert.deepEqual(await categoryValues("food"),["0,00","400,00","400,00"]);
    assert.deepEqual(await categoryValues("subscription"),["14,99","0,00","14,99"]);
    assert.deepEqual(await categoryValues("insurance"),["0,00","7,50","7,50"]);
    assert.deepEqual(await categoryValues("other"),["0,00","15,00","15,00"]);
    assert.deepEqual(await categoryValues(),["1.314,99","422,50","1.737,49"]);
    assert.deepEqual(await tones(".payer"),["blue","green"]);
    assert.deepEqual(await el(".payer-head strong").allTextContents(),["1.314,99 €","422,50 €"]);
    assert.deepEqual(await subtotals(),["1.214,99 €","100,00 €","407,50 €","15,00 €"]);
    const order = () => el(".expense").evaluateAll(els=>els.map(e=>e.dataset.index));
    assert.deepEqual(await order(),["6","3","1","0","2","4","5"]);
    const beforeRounding = structuredClone(data);
    await roundUp.check();
    await el("#round-up:enabled").waitFor();
    assert.deepEqual(data,{...beforeRounding,round_up:true});
    await el("#refresh").click();
    await el("#round-up:enabled").waitFor();
    assert(await roundUp.isChecked());
    assert.deepEqual(await categoryValues("subscription"),["15","0","15"]);
    assert.deepEqual(await categoryValues("insurance"),["0","8","8"]);
    assert.deepEqual(await categoryValues("car"),["100","0","100"]);
    assert.deepEqual(await categoryValues(),["1.315","423","1.738"]);
    assert.doesNotMatch(await el("#view").textContent(),/,\d\d\s*€/);
    assert.deepEqual(await shareValues("adjustment"),["− 242 €","+ 242 €"]);
    await el(".expense").filter({hasText:"Musik"}).click();
    assert.equal(await el("[name=amount]").inputValue(),"4,99");
    assert.match(await el("output").innerText(),/4,99/);
    await submit();
    assert.deepEqual(data,{...beforeRounding,round_up:true});
    for (const width of [1680,1480,1200,980,968,967,768,375,320]) {
      await page.setViewportSize({width,height:4000});
      await setNarrow(width<768);
      assert.equal(await menu.isVisible(),width<768);
      const header = await el("header").boundingBox();
      const title = await el("header h1").boundingBox();
      if(width<768){
        const icon = await menu.boundingBox();
        assert.equal(title.x-header.x,52);
        assert(icon.x+icon.width<=title.x && icon.y<=title.y && icon.y+icon.height>=title.y+title.height);
        const before = await page.evaluate(()=>window.menuToggles);
        await page.getByRole("button",{name:"Menü öffnen"}).click();
        assert.equal(await page.evaluate(()=>window.menuToggles),before+1);
      } else {
        assert.equal(title.x-header.x,36);
        assert.equal(header.height,56);
      }
      assert(await el("header").evaluate(e=>e.scrollWidth<=e.clientWidth));
      const toggleBox = await roundUp.boundingBox();
      const refreshBox = await el("#refresh").boundingBox();
      assert(toggleBox.x+toggleBox.width<=refreshBox.x && Math.abs(toggleBox.y-refreshBox.y)<15);
      const layout = await el("#view .summaries, #view section").evaluateAll(blocks=>blocks.map(block=>({
        label:block.querySelector("h2")?.textContent.split(" · ")[0] ?? block.querySelectorAll(".summary").length,
        ...block.getBoundingClientRect().toJSON()
      })));
      assert.deepEqual(layout.map(b=>b.label),[4,"Fixkosten pro Monat","Einnahmen","Monatlicher Ausgleich",
        "Wer zahlt was?","Monatliche Kosten nach Kategorie"]);
      const [cards,fixed,income,compare,payments,categories] = layout;
      assert(fixed.top>=cards.bottom && fixed.left===cards.left && income.right===cards.right);
      if(width>=968){
        assert(fixed.top===income.top && fixed.right<income.left);
      } else {
        assert(income.top>fixed.bottom && fixed.left===income.left);
      }
      assert(income.bottom<compare.top && compare.bottom<payments.top && payments.bottom<categories.top);
      assert([compare,payments,categories].every(b=>b.left===income.left && b.width===income.width));
      const [a,b] = await el(".payer").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
      assert(width>=768 ? a.right<=b.left && a.top===b.top : a.bottom<=b.top && a.left===b.left);
      for (const dark of [false,true]) {
        await theme(dark);
        assert.equal(await el("td").first().evaluate(e=>getComputedStyle(e).color),
          await el("main").evaluate(e=>getComputedStyle(e).color));
        const badges=await el(".expense .category").evaluateAll(els=>els.map(e=>({
          color:getComputedStyle(e).color, text:e.innerText.trim(),
          fits:e.scrollWidth<=e.clientWidth && e.offsetHeight<44
        })));
        assert.deepEqual(badges.map(b=>b.text),["Abo","Abo","Wohnung","Auto","Familienbedarf","Versicherung","Sonstiges"]);
        assert.equal(new Set(badges.map(b=>b.color)).size,6);
        assert(badges.every(b=>b.fits),JSON.stringify({width,badges}));
        assert(await el("main").evaluate(e=>e.scrollWidth<=e.clientWidth));
        assert(await el("#shares button, #share-result td").evaluateAll(els=>
          els.every(e=>e.scrollWidth<=e.clientWidth+1)));
        // Auf schmalen Geräten ist der Tabellenkopf nur für Screenreader vorhanden.
        const compact = (await el("#categories table").boundingBox()).width<=560;
        const visibleRows=compact ? "#categories tbody tr, #categories tfoot tr" : "#categories tr";
        assert(await el(visibleRows).evaluateAll(rows=>rows.every(row=>{
          const box=row.getBoundingClientRect();
          return row.scrollWidth<=row.clientWidth+1 && [...row.cells].every(cell=>{
            const rect=cell.getBoundingClientRect();
            return rect.left>=box.left-1 && rect.right<=box.right+1 && cell.scrollWidth<=cell.clientWidth+1;
          });
        })));
        assert.equal(await el("#categories tbody td small").first().isVisible(),compact);
        if (process.env.PREVIEW && [375,980,1200,1480].includes(width)) {
          const height=await el("haushaltsbudget-panel").evaluate(e=>{
            e.scrollTop=0;
            return Math.ceil(e.shadowRoot.querySelector(".dashboard").getBoundingClientRect().bottom)+20;
          });
          await page.screenshot({path:path.join(process.env.PREVIEW,"budget"+width+(dark?"-dark":"")+".png"),
            clip:{x:0,y:0,width,height}});
          await el("header").screenshot({
            path:path.join(process.env.PREVIEW,"budget-header"+width+(dark?"-dark":"")+".png")
          });
          await el("#shares").screenshot({
            path:path.join(process.env.PREVIEW,"budget-anteile"+width+(dark?"-dark":"")+".png")
          });
          await el("#categories").screenshot({
            path:path.join(process.env.PREVIEW,"budget-tabelle"+width+(dark?"-dark":"")+".png")
          });
          if (width===980) await el("section:has(> .payer-grid)").screenshot({
            path:path.join(process.env.PREVIEW,"budget-kategorien"+(dark?"-dark":"")+".png")
          });
        }
      }
    }
    // Eine geöffnete Seitenleiste verkleinert die Panelbreite bei gleicher Fensterbreite.
    await setNarrow(false);
    assert(await menu.isHidden());
    const sidebar = open => page.evaluate(on=>document.body.style.marginLeft=on?"256px":"0",open);
    const twoColumns = () => el(".dashboard").evaluate(e=>
      e.firstElementChild.getBoundingClientRect().right<=e.lastElementChild.getBoundingClientRect().left);
    await page.setViewportSize({width:1180,height:900});
    assert(await twoColumns());
    await sidebar(true);
    assert.equal(await twoColumns(),false);
    await page.setViewportSize({width:2560,height:1440});
    await page.evaluate(()=>document.body.style.setProperty("--header-height","64px"));
    assert.equal((await el("header").boundingBox()).height,64);
    await page.evaluate(()=>document.body.style.setProperty("--safe-area-inset-top","8px"));
    assert.equal((await el("header").boundingBox()).height,72);
    await page.evaluate(()=>document.body.style.removeProperty("--safe-area-inset-top"));
    await page.evaluate(()=>document.body.style.removeProperty("--header-height"));
    assert(await twoColumns());
    assert(await el(".columns").isVisible());
    assert(await el(".payer-grid").evaluate(e=>e.children[0].offsetTop===e.children[1].offsetTop));
    await el("haushaltsbudget-panel").evaluate(e=>e.scrollTop=0);
    assert(await el("main").evaluate(e=>e.scrollWidth<=e.clientWidth));
    if(process.env.PREVIEW){
      await el("haushaltsbudget-panel").screenshot({path:path.join(process.env.PREVIEW,"budget-wqhd-dark.png")});
    }
    await sidebar(false);
    await page.setViewportSize({width:320,height:4000});
    await setNarrow(true);
    failSave = true;
    await el(".round-switch").click();
    await el("#round-up:enabled").waitFor();
    assert.match(await el("#error").innerText(),/Speichern fehlgeschlagen/);
    assert(await roundUp.isChecked());
    failSave = false;
    await roundUp.uncheck();
    await el("#round-up:enabled").waitFor();
    assert.deepEqual(data,beforeRounding);
    await el("#refresh").click();
    await el("#round-up:enabled").waitFor();
    assert.equal(await roundUp.isChecked(),false);
    assert.deepEqual(await categoryValues(),["1.314,99","422,50","1.737,49"]);
    assert.deepEqual(await shareValues("adjustment"),["− 241,50 €","+ 241,50 €"]);
    assert.deepEqual(await shareValues("net-cost"),["1.073,49 €","664,00 €"]);
    if(process.env.PREVIEW){
      await setNarrow(false);
      await page.setViewportSize({width:1480,height:2000});
      await el("#shares").screenshot({path:path.join(process.env.PREVIEW,"budget-anteile-cent.png")});
      await page.setViewportSize({width:320,height:4000});
      await setNarrow(true);
    }
    await el(".expense").filter({hasText:"Streaming"}).click();
    assert.equal(await el("[name=name]").inputValue(),"Streaming");
    await el("[name=payer]").selectOption("1");
    await submit();
    assert.equal(await el(".payer").last().locator(".expense").filter({hasText:"Streaming"}).count(),1);
    assert.deepEqual(await order(),["6","1","0","3","2","4","5"]);
    assert.deepEqual(await el(".payer-head strong").allTextContents(),["1.304,99 €","432,50 €"]);
    assert.deepEqual(await categoryValues("subscription"),["4,99","10,00","14,99"]);
    assert.deepEqual(await categoryValues(),["1.304,99","432,50","1.737,49"]);
    assert.deepEqual(await subtotals(),["1.204,99 €","100,00 €","417,50 €","15,00 €"]);
    await el(".expense").filter({hasText:"Streaming"}).click();
    await el("[name=shared]").selectOption("no");
    await submit();
    assert.deepEqual(await order(),["6","1","0","2","4","3","5"]);
    assert.deepEqual(await subtotals(),["1.204,99 €","100,00 €","407,50 €","25,00 €"]);
    assert.equal(data.expenses[3].name,"Streaming");
    assert.equal(data.expenses[3].shared,false);
    // Lesezugriff nach dem Wechsel auf ein anderes Konto.
    canEdit = false;
    const savedRevision = revision;
    const login = (id,denied=false) => page.evaluate(({id,denied})=>{
      const host=document.querySelector("haushaltsbudget-panel");
      host.hass={themes:{darkMode:true},user:{id},callWS:denied
        ? async()=>{throw {code:"unauthorized",message:"Kein Zugriff"};}
        : window.request};
    },{id,denied});
    await login("reader");
    await el("#access-label").waitFor();
    assert.equal(await el("#people,#extra,.add-expense,button.item").count(),0);
    assert(await el("#round-up").isHidden());
    assert(await el("#round-up").isDisabled());
    assert(await el("#categories table").isVisible());
    assert(await el(".extra").isVisible());
    await el(".expense").first().click();
    assert(await el("dialog").isHidden());
    await option("balanced").click();
    assert.equal(await option("balanced").getAttribute("aria-pressed"),"true");
    assert.equal(revision,savedRevision);
    await el("#refresh").click();
    await el("#refresh:enabled").waitFor();
    for (const width of [320,375,1480]){
      await page.setViewportSize({width,height:2200});
      await setNarrow(width<768);
      assert(await el("header,main").evaluateAll(els=>els.every(e=>e.scrollWidth<=e.clientWidth)));
      if(process.env.PREVIEW && width===1480){
        await el("haushaltsbudget-panel").evaluate(e=>e.scrollTop=0);
        await page.screenshot({path:path.join(process.env.PREVIEW,"budget-lesezugriff.png"),
          clip:{x:0,y:0,width,height:840}});
      }
    }
    await login("reader",true);
    await el("#refresh").click();
    await el("#error").waitFor();
    assert.equal(await el("#view").innerText(),"");
    assert.equal(await el("#error").innerText(),"Kein Zugriff");
    assert.equal(await el("dialog form").count(),0);
    canEdit=true;
    await login("editor");
    await el("#people").waitFor();
    assert(await el("#round-up").isEnabled());
    await el(".expense").first().click();
    await el("dialog").waitFor();
    await login("none",true);
    await el("#error").waitFor();
    assert.equal(await el("#view").innerText(),"");
    assert.equal(await el("dialog form").count(),0);
    assert.equal(revision,savedRevision);
    assert.deepEqual(errors,[]);
    console.log("OK: Kopfzeile, Spalten und Reihenfolge, Fixkosten je Person, Kategorietabelle, Hell/Dunkel, 320 px bis WQHD mit Seitenleiste");
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
