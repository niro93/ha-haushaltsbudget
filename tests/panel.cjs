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
    await page.exposeFunction("request",msg=>{
      if(msg.type==="haushaltsbudget/save"){
        assert.equal(msg.revision,revision++);
        data=msg.data;
      } else assert.equal(msg.type,"haushaltsbudget/get");
      const result = JSON.parse(execFileSync(process.env.PYTHON || "python",
        ["-B",path.join(__dirname,"test_budget.py"),"--calculate"],{input:JSON.stringify(data)}));
      return {data,result,revision};
    });
    page.setDefaultTimeout(4500);
    await page.setContent('<style>body{margin:0;height:100vh}</style><haushaltsbudget-panel></haushaltsbudget-panel>');
    await page.addScriptTag({path:path.resolve(__dirname,"../custom_components/haushaltsbudget/panel.js")});
    await page.evaluate(()=>document.querySelector("haushaltsbudget-panel").hass={callWS:window.request});
    const el = s=>page.locator(s);
    async function submit(){
      await el('button[type=submit]').click();
      await el("dialog").waitFor({state:"hidden"});
    }
    await el("#people").click();
    for(const [key,value] of Object.entries({name0:"Alex",name1:"Sam",net0:"3000",net1:"2000"}))
      await el('[name='+key+']').fill(value);
    await submit();
    await el("#add").click();
    await el("[name=name]").fill("Autoversicherung");
    await el("[name=amount]").fill("1200,00");
    await el("[name=months]").selectOption("12");
    await el("[name=shared]").selectOption("no");
    await el("[name=category]").selectOption("car");
    assert.match(await el("output").innerText(),/100,00/);
    await submit();
    await el("#add").click();
    await el("[name=name]").fill("Miete");
    await el("[name=amount]").fill("1200");
    await el("[name=category]").selectOption("home");
    await submit();
    await el("#weighted").click();
    assert.match(await el(".transfer").innerText(),/480,00/);
    await el("#extra").click();
    await el("[name=name]").fill("Kindergeld");
    await el("[name=amount]").fill("250");
    await el("[name=recipient]").selectOption("1");
    await submit();
    assert.match(await el(".transfer").innerText(),/514,29/);
    await el(".extra").click();
    await el("[name=include]").uncheck();
    await submit();
    assert.match(await el(".transfer").innerText(),/480,00/);
    assert.match(await el(".summary").last().innerText(),/3.950,00/);
    for(const width of [980,375,320]){
      await page.setViewportSize({width,height:width<500?1530:1380});
      assert(await el("main").evaluate(e=>e.scrollWidth<=e.clientWidth));
      if (process.env.PREVIEW && width!==320)
        await page.screenshot({path:path.join(process.env.PREVIEW,"budget"+width+".png")});
    }
    await el(".item:not(.extra)").first().click();
    assert.equal(await el("[name=months]").inputValue(),"12");
    await el("[name=amount]").fill("600");
    await submit();
    assert.match(await el(".item:not(.extra)").first().innerText(),/50,00/);
    await el(".item:not(.extra)").first().click();
    page.once("dialog", dialog=>dialog.accept());
    await el("#delete").click();
    await el("dialog").waitFor({state:"hidden"});
    assert.equal(await el(".item:not(.extra)").count(),1);
    await el(".extra").click();
    page.once("dialog", dialog=>dialog.accept());
    await el("#delete").click();
    await el("dialog").waitFor({state:"hidden"});
    assert.equal(await el(".extra").count(),0);
    await el("#add").click();
    await el("[name=name]").fill("Windeln");
    await el("[name=amount]").fill("35");
    await el("[name=category]").selectOption("food");
    assert.equal(await el("#familyHint").isVisible(),true);
    await submit();
    await el("#add").click();
    await el("[name=name]").fill("Streaming");
    await el("[name=amount]").fill("120");
    await el("[name=months]").selectOption("12");
    await el("[name=category]").selectOption({label:"Abo"});
    assert.equal(await el("#familyHint").isVisible(),false);
    await submit();
    await el("details summary").click();
    assert.match(await el("details").innerText(),/Familienbedarf\s+Lebensmittel, Kind & Haustier\s+35,00/);
    assert.match(await el("details").innerText(),/Abos\s+10,00/);
    assert(await el("main").evaluate(e=>e.scrollWidth<=e.clientWidth));
    await el(".item").filter({hasText:"Windeln"}).click();
    assert.equal(await el("[name=category]").inputValue(),"food");
    assert.equal(await el("#familyHint").isVisible(),true);
    await el("#cancel").click();
    assert.deepEqual(errors,[]);
    console.log("OK: Gehälter, Anlegen, Jahresbetrag, Aufteilung, Breiten 980/375/320, Ändern, Löschen, Familienbedarf und Abos");
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
