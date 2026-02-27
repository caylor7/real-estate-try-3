import { useState } from "react";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, Area, AreaChart } from "recharts";

const fmt = (v) => {
  if (Math.abs(v) >= 1000000) return `$${(v / 1000000).toFixed(2)}M`;
  if (Math.abs(v) >= 1000) return `$${(v / 1000).toFixed(0)}K`;
  return `$${Math.round(v).toLocaleString()}`;
};
const fmtFull = (v) => (v < 0 ? `-$${Math.abs(Math.round(v)).toLocaleString()}` : `$${Math.round(v).toLocaleString()}`);

function monthlyPI(principal, annualRate, termMonths) {
  const r = annualRate / 12;
  if (r === 0) return principal / termMonths;
  return (principal * r * Math.pow(1 + r, termMonths)) / (Math.pow(1 + r, termMonths) - 1);
}

function buildAmortization(principal, annualRate, termMonths, extraMonthly = 0) {
  const r = annualRate / 12;
  const pmt = monthlyPI(principal, annualRate, termMonths);
  let balance = principal;
  let totalInterest = 0;
  const schedule = [];
  for (let m = 1; m <= termMonths && balance > 0.01; m++) {
    const interestPmt = balance * r;
    let principalPmt = pmt - interestPmt + extraMonthly;
    if (principalPmt > balance) principalPmt = balance;
    balance = Math.max(0, balance - principalPmt);
    totalInterest += interestPmt;
    schedule.push({ month: m, balance, interestPmt, principalPmt, totalInterest });
  }
  return schedule;
}

function runSim(p) {
  const { purchasePrice, downPct, renovations, closingCosts, mortgageTerm, extraPrincipal, mortgageRate,
    propTaxRatePct, insuranceAnnual, pmiFixed, hoaMonthly,
    apprRate, rentStart, rentGrowthRate, vacancyPct, maintenancePctRent,
    marketReturn, rentingMonthly, taxCreditYear1, holdYears } = p;

  const downAmt = purchasePrice * (downPct / 100);
  const loanAmount = purchasePrice - downAmt;
  const totalCash = downAmt + closingCosts + renovations;
  const termMos = mortgageTerm * 12;
  const amort = buildAmortization(loanAmount, mortgageRate, termMos, extraPrincipal);
  const basePImt = monthlyPI(loanAmount, mortgageRate, termMos);
  const propTaxMonthly = (purchasePrice * (propTaxRatePct / 100)) / 12;
  const insuranceMonthly = insuranceAnnual / 12;

  const rentScenario = [];
  for (let yr = 0; yr <= holdYears; yr++) {
    rentScenario.push({ year: yr, marketValue: totalCash * Math.pow(1 + marketReturn / 100, yr) });
  }

  const buyScenario = [];
  let cumulativeCashflow = 0;
  for (let yr = 0; yr <= holdYears; yr++) {
    const homeValue = (purchasePrice + renovations) * Math.pow(1 + apprRate / 100, yr);
    const monthIdx = Math.min(yr * 12, amort.length - 1);
    const loanBalance = yr === 0 ? loanAmount : (amort[monthIdx - 1]?.balance ?? 0);
    const equity = homeValue - loanBalance;
    const midBalance = yr === 0 ? loanAmount : ((amort[Math.max(0, (yr - 1) * 12)]?.balance ?? 0) + loanBalance) / 2;
    const pmiMo = downPct < 20 && (midBalance / purchasePrice) > 0.78 ? pmiFixed : 0;
    const totalMonthlyPITI = basePImt + extraPrincipal + propTaxMonthly + insuranceMonthly + pmiMo + hoaMonthly;
    let grossAnnualRent = 0;
    if (yr >= 1) grossAnnualRent = rentStart * 12 * Math.pow(1 + rentGrowthRate / 100, yr - 1);
    const netRentIncome = grossAnnualRent * (1 - vacancyPct / 100);
    const maintenanceCost = grossAnnualRent * (maintenancePctRent / 100);
    const annualOwnershipCost = totalMonthlyPITI * 12;
    const annualCashflow = netRentIncome - annualOwnershipCost - maintenanceCost + (yr === 1 ? taxCreditYear1 : 0);
    if (yr > 0) cumulativeCashflow += annualCashflow;
    buyScenario.push({
      year: yr, homeValue: Math.round(homeValue), loanBalance: Math.round(loanBalance), equity: Math.round(equity),
      pmiMo: Math.round(pmiMo), totalMonthlyPITI: Math.round(totalMonthlyPITI),
      grossAnnualRent: Math.round(grossAnnualRent), netRentIncome: Math.round(netRentIncome),
      maintenanceCost: Math.round(maintenanceCost), annualOwnershipCost: Math.round(annualOwnershipCost),
      annualCashflow: Math.round(annualCashflow), cumulativeCashflow: Math.round(cumulativeCashflow),
    });
  }

  const finalHomeValue = buyScenario[holdYears].homeValue;
  const finalEquity = buyScenario[holdYears].equity;
  const exitCosts = finalHomeValue * 0.07;
  const netProceeds = finalEquity - exitCosts;
  const totalBuyGain = netProceeds + cumulativeCashflow - totalCash;
  const totalRentGain = rentScenario[holdYears].marketValue - totalCash;
  const pmiCancelIdx = amort.findIndex(row => row.balance / purchasePrice <= 0.78);
  const pmiCancelMonth = pmiCancelIdx === -1 ? null : pmiCancelIdx + 1;
  const initialPMI = downPct < 20 ? pmiFixed : 0;
  const initialTotalPITI = Math.round(basePImt + extraPrincipal + propTaxMonthly + insuranceMonthly + initialPMI + hoaMonthly);

  return {
    totalCash, downAmt, loanAmount, basePImt: Math.round(basePImt), termMos: amort.length,
    propTaxMonthly: Math.round(propTaxMonthly), insuranceMonthly: Math.round(insuranceMonthly),
    initialPMI, hoaMonthly, initialTotalPITI,
    buyScenario, rentScenario,
    netProceeds: Math.round(netProceeds), cumulativeCashflow: Math.round(cumulativeCashflow),
    totalBuyGain: Math.round(totalBuyGain), totalRentGain: Math.round(totalRentGain),
    exitCosts: Math.round(exitCosts), finalHomeValue: Math.round(finalHomeValue), finalEquity: Math.round(finalEquity),
    finalMarketValue: Math.round(rentScenario[holdYears].marketValue),
    pmiCancelMonth, amort,
  };
}

// ── Shared UI components ──────────────────────────────────────────────────────

const Tip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#0a1520", border: "1px solid #1e3a52", borderRadius: 8, padding: "10px 14px" }}>
      <p style={{ color: "#7eb8d4", marginBottom: 5, fontSize: 12 }}>Year {label}</p>
      {payload.map((p, i) => <p key={i} style={{ color: p.color, margin: "2px 0", fontSize: 12 }}>{p.name}: <strong>{fmtFull(p.value)}</strong></p>)}
    </div>
  );
};

function SL({ label, value, min, max, step, onChange, disp, hint }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
        <span style={{ fontSize: 10, color: "#5a8aaa", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#ddeeff" }}>{disp ?? value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ width: "100%", accentColor: "#3b82f6", cursor: "pointer" }} />
      {hint && <p style={{ fontSize: 10, color: "#2a4a60", marginTop: 2, lineHeight: 1.4 }}>{hint}</p>}
    </div>
  );
}

function Card({ label, value, sub, color }) {
  return (
    <div style={{ background: "#0b1c2c", border: `1px solid ${color ? color + "44" : "#1e3a52"}`, borderRadius: 10, padding: "13px 16px", flex: 1, minWidth: 140, boxShadow: color ? `0 0 16px ${color}15` : "none" }}>
      <div style={{ fontSize: 10, color: "#3a5f7a", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: color || "#ddeeff", fontFamily: "Georgia,serif" }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: "#3a5f7a", marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

// ── Setup screen number input ─────────────────────────────────────────────────

function Field({ label, value, onChange, prefix, suffix, hint, type = "number", min, max, step, placeholder }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <label style={{ display: "block", fontSize: 11, color: "#5a8aaa", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>{label}</label>
      <div style={{ display: "flex", alignItems: "center", background: "#0b1c2c", border: "1px solid #1e3a52", borderRadius: 8, overflow: "hidden", focusWithin: "border-color: #3b82f6" }}>
        {prefix && <span style={{ padding: "0 12px", color: "#4a7090", fontSize: 15, borderRight: "1px solid #1e3a52", height: 42, display: "flex", alignItems: "center" }}>{prefix}</span>}
        <input
          type={type}
          value={value}
          min={min} max={max} step={step}
          placeholder={placeholder}
          onChange={e => onChange(type === "number" ? Number(e.target.value) : e.target.value)}
          style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: "#ddeeff", fontSize: 15, padding: "0 14px", height: 42, fontFamily: "Georgia,serif" }}
        />
        {suffix && <span style={{ padding: "0 12px", color: "#4a7090", fontSize: 13, borderLeft: "1px solid #1e3a52", height: 42, display: "flex", alignItems: "center" }}>{suffix}</span>}
      </div>
      {hint && <p style={{ fontSize: 10, color: "#2a4a60", marginTop: 5, lineHeight: 1.5 }}>{hint}</p>}
    </div>
  );
}

// ── Setup Screen ──────────────────────────────────────────────────────────────

function SetupScreen({ onStart }) {
  const [form, setForm] = useState({
    address: "",
    purchasePrice: 500000,
    downPct: 20,
    renovations: 0,
    closingCosts: 15000,
    mortgageRate: 5.9,
    rentStart: 3500,
    rentingMonthly: 3500,
  });
  const setF = k => v => setForm(prev => ({ ...prev, [k]: v }));

  const downAmt = form.purchasePrice * (form.downPct / 100);
  const loanAmt = form.purchasePrice - downAmt;
  const totalCash = downAmt + form.closingCosts + form.renovations;
  const needsPMI = form.downPct < 20;

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(150deg,#050d15 0%,#091828 60%,#060f1a 100%)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 20px", fontFamily: "Georgia,serif" }}>

      <div style={{ marginBottom: 36, textAlign: "center" }}>
        <div style={{ fontSize: 10, color: "#2a5570", textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 10 }}>Real Estate Investment Calculator</div>
        <h1 style={{ margin: 0, fontSize: 28, color: "#ddeeff", fontWeight: 700 }}>Buy vs. Rent Analysis</h1>
        <p style={{ margin: "10px 0 0", color: "#3a6a8a", fontSize: 14 }}>Enter your property details to generate a full financial projection</p>
      </div>

      <div style={{ width: "100%", maxWidth: 720, background: "#07111c", border: "1px solid #152535", borderRadius: 16, padding: "36px 40px" }}>

        {/* Property */}
        <div style={{ fontSize: 10, color: "#3b82f6", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 18, paddingBottom: 10, borderBottom: "1px solid #122030" }}>🏡 Property Details</div>
        <Field label="Property Address" value={form.address} onChange={setF("address")} type="text" placeholder="e.g. 123 Main St, Miami, FL" hint="Used for labeling your analysis — does not affect calculations" />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 24px" }}>
          <Field label="Purchase Price" value={form.purchasePrice} onChange={setF("purchasePrice")} prefix="$" min={50000} max={5000000} step={5000} />
          <Field label="Down Payment" value={form.downPct} onChange={setF("downPct")} suffix="%" min={3} max={50} step={0.5} hint={`$${downAmt.toLocaleString()} down · $${loanAmt.toLocaleString()} loan${needsPMI ? " · PMI required" : " · No PMI"}`} />
          <Field label="Renovation Budget" value={form.renovations} onChange={setF("renovations")} prefix="$" min={0} max={500000} step={5000} hint="Adds to your cost basis and starting home value" />
          <Field label="Closing Costs" value={form.closingCosts} onChange={setF("closingCosts")} prefix="$" min={0} max={100000} step={500} hint={`Total cash needed: $${totalCash.toLocaleString()}`} />
        </div>

        {/* Mortgage */}
        <div style={{ fontSize: 10, color: "#f59e0b", textTransform: "uppercase", letterSpacing: "0.12em", margin: "24px 0 18px", paddingBottom: 10, borderBottom: "1px solid #122030" }}>🏦 Mortgage</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 24px" }}>
          <Field label="Interest Rate" value={form.mortgageRate} onChange={setF("mortgageRate")} suffix="% APR" min={2} max={12} step={0.05} hint={`Monthly P&I: $${Math.round(monthlyPI(loanAmt, form.mortgageRate / 100, 360)).toLocaleString()}`} />
        </div>

        {/* Rental */}
        <div style={{ fontSize: 10, color: "#22c55e", textTransform: "uppercase", letterSpacing: "0.12em", margin: "24px 0 18px", paddingBottom: 10, borderBottom: "1px solid #122030" }}>💰 Rental Income & Comparison</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 24px" }}>
          <Field label="Expected Monthly Rent" value={form.rentStart} onChange={setF("rentStart")} prefix="$" suffix="/mo" min={500} max={20000} step={50} hint="What you'd charge tenants starting Year 2" />
          <Field label="Alternative Monthly Rent" value={form.rentingMonthly} onChange={setF("rentingMonthly")} prefix="$" suffix="/mo" min={500} max={20000} step={50} hint="What you'd pay to rent instead of buying" />
        </div>

        {/* Summary bar */}
        <div style={{ background: "#0b1c2c", border: "1px solid #1a3040", borderRadius: 10, padding: "16px 20px", marginTop: 8, marginBottom: 28, display: "flex", gap: 24, flexWrap: "wrap" }}>
          {[
            ["Purchase Price", `$${form.purchasePrice.toLocaleString()}`],
            ["Down Payment", `$${downAmt.toLocaleString()} (${form.downPct}%)`],
            ["Loan Amount", `$${loanAmt.toLocaleString()}`],
            ["Total Cash Needed", `$${totalCash.toLocaleString()}`],
            ["PMI Required", needsPMI ? "Yes" : "No"],
          ].map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: 9, color: "#3a5f7a", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 3 }}>{k}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#ddeeff" }}>{v}</div>
            </div>
          ))}
        </div>

        <button
          onClick={() => onStart(form)}
          disabled={!form.purchasePrice || form.purchasePrice < 1000}
          style={{ width: "100%", padding: "16px 0", background: "linear-gradient(135deg, #1e5799, #2563eb)", border: "none", borderRadius: 10, color: "#fff", fontSize: 16, fontWeight: 700, fontFamily: "Georgia,serif", cursor: "pointer", letterSpacing: "0.03em", opacity: form.purchasePrice >= 1000 ? 1 : 0.5 }}
        >
          Generate Analysis →
        </button>
        <p style={{ textAlign: "center", fontSize: 10, color: "#2a4a60", marginTop: 12 }}>You can fine-tune all other parameters (taxes, insurance, PMI, HOA, appreciation, etc.) on the next screen</p>
      </div>
    </div>
  );
}

// ── Analysis Screen ───────────────────────────────────────────────────────────

function AnalysisScreen({ property, onBack }) {
  const [tab, setTab] = useState("overview");
  const [p, setP] = useState({
    purchasePrice: property.purchasePrice,
    downPct: property.downPct,
    renovations: property.renovations,
    closingCosts: property.closingCosts,
    mortgageTerm: 30,
    extraPrincipal: 0,
    mortgageRate: property.mortgageRate / 100,
    propTaxRatePct: 1.1,
    insuranceAnnual: Math.round(property.purchasePrice * 0.006 / 100) * 100,
    pmiFixed: property.downPct < 20 ? Math.round(property.purchasePrice * (1 - property.downPct / 100) * 0.005 / 12) : 0,
    hoaMonthly: 0,
    apprRate: 4.5,
    rentStart: property.rentStart,
    rentGrowthRate: 3.5,
    vacancyPct: 5,
    maintenancePctRent: 8,
    marketReturn: 8,
    rentingMonthly: property.rentingMonthly,
    taxCreditYear1: 0,
    holdYears: 15,
  });
  const set = k => v => setP(prev => ({ ...prev, [k]: v }));
  const r = runSim(p);
  const buyWins = r.totalBuyGain > r.totalRentGain;

  const chartData = r.buyScenario.map((b, i) => ({
    year: b.year, "Home Value": b.homeValue, "Loan Balance": b.loanBalance, "Equity": b.equity,
    "Market Portfolio": Math.round(r.rentScenario[i].marketValue),
    "Annual Cashflow": b.annualCashflow, "Cum Cashflow": b.cumulativeCashflow,
    "PITI+HOA/mo": b.totalMonthlyPITI,
  }));

  const TABS = ["overview", "piti detail", "cashflow", "equity", "comparison", "amortization"];
  const displayAddress = property.address || `$${property.purchasePrice.toLocaleString()} Property`;

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(150deg,#050d15 0%,#091828 60%,#060f1a 100%)", color: "#b0cce0", fontFamily: "Georgia,serif" }}>

      {/* Header */}
      <div style={{ background: "#07111c", borderBottom: "1px solid #152535", padding: "16px 32px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 10, color: "#2a5570", textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 3 }}>Investment Analysis · Buy vs. Rent</div>
          <h1 style={{ margin: 0, fontSize: 19, color: "#ddeeff", fontWeight: 700 }}>{displayAddress}</h1>
          <p style={{ margin: "3px 0 0", color: "#3a6a8a", fontSize: 12 }}>Full PITI Analysis · {p.holdYears}-Year Projection · {p.downPct}% Down</p>
        </div>
        <button onClick={onBack} style={{ background: "#0b1c2c", border: "1px solid #1e3a52", borderRadius: 8, color: "#5a8aaa", padding: "8px 16px", cursor: "pointer", fontFamily: "Georgia,serif", fontSize: 12 }}>
          ← New Analysis
        </button>
      </div>

      <div style={{ display: "flex" }}>
        {/* Sidebar */}
        <div style={{ width: 256, flexShrink: 0, background: "#07111c", borderRight: "1px solid #122030", padding: "18px 14px", overflowY: "auto", maxHeight: "calc(100vh - 72px)", position: "sticky", top: 0 }}>
          <div style={{ fontSize: 9, color: "#2a5570", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 12 }}>⚙ Fine-Tune Parameters</div>

          {/* Property */}
          <div style={{ background: "#0b1c2c", borderRadius: 8, padding: 11, marginBottom: 10, border: "1px solid #1a3040" }}>
            <div style={{ fontSize: 9, color: "#7eb8d4", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Property</div>
            <SL label="Purchase Price" value={p.purchasePrice} min={50000} max={5000000} step={5000} onChange={set("purchasePrice")} disp={`$${p.purchasePrice.toLocaleString()}`} />
            <SL label="Down Payment" value={p.downPct} min={3} max={50} step={0.5} onChange={set("downPct")} disp={`${p.downPct}% ($${Math.round(p.purchasePrice * p.downPct / 100).toLocaleString()})`} />
            <SL label="Renovations" value={p.renovations} min={0} max={300000} step={5000} onChange={set("renovations")} disp={`$${p.renovations.toLocaleString()}`} />
            <SL label="Closing Costs" value={p.closingCosts} min={0} max={100000} step={500} onChange={set("closingCosts")} disp={`$${p.closingCosts.toLocaleString()}`} />
          </div>

          {/* Mortgage */}
          <div style={{ background: "#0b1c2c", borderRadius: 8, padding: 11, marginBottom: 10, border: "1px solid #1a3040" }}>
            <div style={{ fontSize: 9, color: "#3b82f6", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Mortgage</div>
            <div style={{ display: "flex", gap: 5, marginBottom: 11 }}>
              {[15, 30].map(y => <button key={y} onClick={() => set("mortgageTerm")(y)} style={{ flex: 1, padding: "5px 0", borderRadius: 5, border: "none", cursor: "pointer", background: p.mortgageTerm === y ? "#1e5799" : "#122030", color: p.mortgageTerm === y ? "#ddeeff" : "#3a6070", fontSize: 12, fontFamily: "Georgia,serif", fontWeight: p.mortgageTerm === y ? 700 : 400 }}>{y}-yr</button>)}
            </div>
            <SL label="Interest Rate" value={p.mortgageRate * 100} min={2} max={12} step={0.05} onChange={v => set("mortgageRate")(v / 100)} disp={`${(p.mortgageRate * 100).toFixed(2)}%`} />
            <SL label="Extra Principal/mo" value={p.extraPrincipal} min={0} max={2000} step={50} onChange={set("extraPrincipal")} disp={`$${p.extraPrincipal}/mo`} hint="Removes PMI faster; saves interest" />
          </div>

          {/* PITI */}
          <div style={{ background: "#0b1c2c", borderRadius: 8, padding: 11, marginBottom: 10, border: "1px solid #1a3040" }}>
            <div style={{ fontSize: 9, color: "#f59e0b", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>PITI Components</div>
            <SL label="Property Tax Rate" value={p.propTaxRatePct} min={0.3} max={3} step={0.05} onChange={set("propTaxRatePct")} disp={`${p.propTaxRatePct}%`} />
            <SL label="Insurance (annual)" value={p.insuranceAnnual} min={500} max={20000} step={100} onChange={set("insuranceAnnual")} disp={`$${(p.insuranceAnnual / 12).toFixed(0)}/mo`} />
            {p.downPct < 20 && <SL label="PMI (monthly)" value={p.pmiFixed} min={0} max={1000} step={5} onChange={set("pmiFixed")} disp={`$${p.pmiFixed}/mo`} hint="Cancels at 78% LTV by law" />}
            <SL label="HOA Monthly" value={p.hoaMonthly} min={0} max={2000} step={25} onChange={set("hoaMonthly")} disp={`$${p.hoaMonthly}/mo`} />
          </div>

          {/* Returns */}
          <div style={{ background: "#0b1c2c", borderRadius: 8, padding: 11, marginBottom: 10, border: "1px solid #1a3040" }}>
            <div style={{ fontSize: 9, color: "#22c55e", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Property Returns</div>
            <SL label="Appreciation" value={p.apprRate} min={0} max={12} step={0.25} onChange={set("apprRate")} disp={`${p.apprRate}%/yr`} />
            <SL label="Starting Rent" value={p.rentStart} min={500} max={20000} step={50} onChange={set("rentStart")} disp={`$${p.rentStart.toLocaleString()}/mo`} />
            <SL label="Rent Growth" value={p.rentGrowthRate} min={0} max={8} step={0.25} onChange={set("rentGrowthRate")} disp={`${p.rentGrowthRate}%/yr`} />
            <SL label="Vacancy" value={p.vacancyPct} min={0} max={20} step={0.5} onChange={set("vacancyPct")} disp={`${p.vacancyPct}%`} />
            <SL label="Maintenance % rent" value={p.maintenancePctRent} min={0} max={20} step={0.5} onChange={set("maintenancePctRent")} disp={`${p.maintenancePctRent}%`} />
          </div>

          {/* Alt */}
          <div style={{ background: "#0b1c2c", borderRadius: 8, padding: 11, marginBottom: 10, border: "1px solid #1a3040" }}>
            <div style={{ fontSize: 9, color: "#a855f7", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Rent + Invest Alt.</div>
            <SL label="Monthly Rent Paid" value={p.rentingMonthly} min={500} max={20000} step={100} onChange={set("rentingMonthly")} disp={`$${p.rentingMonthly.toLocaleString()}/mo`} />
            <SL label="Market Return" value={p.marketReturn} min={3} max={15} step={0.25} onChange={set("marketReturn")} disp={`${p.marketReturn}%/yr`} />
            <SL label="Year-1 Tax Credit" value={p.taxCreditYear1} min={0} max={30000} step={500} onChange={set("taxCreditYear1")} disp={p.taxCreditYear1 > 0 ? `$${p.taxCreditYear1.toLocaleString()}` : "None"} />
          </div>

          <SL label="Hold Period" value={p.holdYears} min={3} max={30} step={1} onChange={set("holdYears")} disp={`${p.holdYears} years`} />
        </div>

        {/* Main */}
        <div style={{ flex: 1, padding: "18px 26px", overflowY: "auto" }}>
          <div style={{ display: "flex", gap: 2, marginBottom: 20, borderBottom: "1px solid #122030", flexWrap: "wrap" }}>
            {TABS.map(t => <button key={t} onClick={() => setTab(t)} style={{ padding: "7px 13px", border: "none", cursor: "pointer", borderRadius: "5px 5px 0 0", background: tab === t ? "#0b1c2c" : "transparent", color: tab === t ? "#7eb8d4" : "#3a6070", fontFamily: "Georgia,serif", fontSize: 11, borderBottom: tab === t ? "2px solid #3b82f6" : "2px solid transparent", textTransform: "capitalize", fontWeight: tab === t ? 700 : 400 }}>{t}</button>)}
          </div>

          {/* OVERVIEW */}
          {tab === "overview" && (
            <div>
              <div style={{ background: buyWins ? "#071a0e" : "#1a0f07", border: `1px solid ${buyWins ? "#166534" : "#92400e"}`, borderRadius: 10, padding: "16px 22px", marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 9, color: buyWins ? "#4ade80" : "#fbbf24", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 3 }}>{p.holdYears}-Year Verdict</div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: buyWins ? "#86efac" : "#fde68a" }}>{buyWins ? "✓ Buying Outperforms" : "⚠ Renting + Investing Outperforms"}</div>
                  <div style={{ fontSize: 12, color: "#4a7090", marginTop: 3 }}>Advantage: <strong style={{ color: buyWins ? "#4ade80" : "#fbbf24" }}>{fmtFull(Math.abs(r.totalBuyGain - r.totalRentGain))}</strong> in favor of {buyWins ? "buying" : "renting"}</div>
                </div>
                <div style={{ textAlign: "right", fontSize: 12 }}>
                  <div style={{ color: "#3a6070", marginBottom: 3 }}>Net gain on {fmt(r.totalCash)} invested</div>
                  <div>Buy: <strong style={{ color: r.totalBuyGain >= 0 ? "#4ade80" : "#f87171" }}>{fmtFull(r.totalBuyGain)}</strong></div>
                  <div>Market: <strong style={{ color: "#fbbf24" }}>{fmtFull(r.totalRentGain)}</strong></div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
                <Card label="Total Cash Needed" value={fmt(r.totalCash)} sub="Down + closing + reno" />
                <Card label="Loan Amount" value={fmt(r.loanAmount)} sub={`${p.mortgageTerm}-yr @ ${(p.mortgageRate * 100).toFixed(2)}%`} />
                <Card label="Full PITI + HOA" value={`$${r.initialTotalPITI.toLocaleString()}/mo`} sub="All costs included" color="#f59e0b" />
                <Card label="Starting Rent" value={`$${p.rentStart.toLocaleString()}/mo`} sub={`${p.rentGrowthRate}%/yr growth`} color="#22c55e" />
              </div>

              {/* PITI panel */}
              <div style={{ background: "#080f18", border: "1px solid #1a3040", borderRadius: 10, padding: "16px 20px", marginBottom: 16 }}>
                <div style={{ fontSize: 10, color: "#f59e0b", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>Monthly Payment Breakdown</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 40px" }}>
                  <div>
                    {[
                      ["Principal & Interest", `$${r.basePImt.toLocaleString()}`, null],
                      p.extraPrincipal > 0 ? ["+ Extra Principal", `$${p.extraPrincipal}`, "#3b82f6"] : null,
                      ["Property Tax", `$${r.propTaxMonthly.toLocaleString()}`, null],
                      ["Homeowners Insurance", `$${r.insuranceMonthly.toLocaleString()}`, null],
                      p.downPct < 20 ? [`PMI (cancels Mo.${r.pmiCancelMonth ?? "?"})`, `$${r.initialPMI.toLocaleString()}`, "#ef4444"] : null,
                      p.hoaMonthly > 0 ? ["HOA", `$${p.hoaMonthly.toLocaleString()}`, null] : null,
                    ].filter(Boolean).map(([k, v, c]) => (
                      <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid #0e1d2a", fontSize: 13 }}>
                        <span style={{ color: "#5a8090" }}>{k}</span><span style={{ color: c || "#ddeeff", fontWeight: 600 }}>{v}</span>
                      </div>
                    ))}
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", fontSize: 15, fontWeight: 700, borderTop: "1px solid #1e3a52", marginTop: 4 }}>
                      <span style={{ color: "#7eb8d4" }}>TOTAL</span>
                      <span style={{ color: "#f59e0b" }}>${r.initialTotalPITI.toLocaleString()}/mo</span>
                    </div>
                  </div>
                  <div style={{ fontSize: 12 }}>
                    <div style={{ color: "#3a5f7a", marginBottom: 8, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>Year 1 Comparison</div>
                    {[
                      ["Own: Full PITI+HOA", `$${r.initialTotalPITI.toLocaleString()}/mo`, r.initialTotalPITI > p.rentingMonthly ? "#f87171" : "#4ade80"],
                      ["Rent alternative", `$${p.rentingMonthly.toLocaleString()}/mo`, null],
                      p.taxCreditYear1 > 0 ? ["Year-1 tax credit ÷12", `+$${Math.round(p.taxCreditYear1 / 12).toLocaleString()}/mo`, "#4ade80"] : null,
                      ["Δ vs renting", `${r.initialTotalPITI - p.taxCreditYear1 / 12 < p.rentingMonthly ? "SAVE" : "COST"} $${Math.abs(Math.round(p.rentingMonthly - (r.initialTotalPITI - p.taxCreditYear1 / 12))).toLocaleString()}/mo`,
                        r.initialTotalPITI - p.taxCreditYear1 / 12 < p.rentingMonthly ? "#4ade80" : "#fbbf24"],
                    ].filter(Boolean).map(([k, v, c]) => (
                      <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid #0e1d2a" }}>
                        <span style={{ color: "#5a8090" }}>{k}</span><span style={{ color: c || "#ddeeff", fontWeight: 600 }}>{v}</span>
                      </div>
                    ))}
                    {p.downPct < 20 && r.pmiCancelMonth && (
                      <div style={{ marginTop: 10, padding: "8px 10px", background: "#060e16", borderRadius: 6, border: "1px solid #1a3040", fontSize: 10, color: "#3a5f7a", lineHeight: 1.6 }}>
                        💡 PMI of ${r.initialPMI}/mo cancels at month {r.pmiCancelMonth} ({(r.pmiCancelMonth / 12).toFixed(1)} yrs)
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Card label={`Home Value Yr${p.holdYears}`} value={fmt(r.finalHomeValue)} />
                <Card label="Final Equity" value={fmt(r.finalEquity)} color="#3b82f6" />
                <Card label="Net Sale Proceeds" value={fmt(r.netProceeds)} sub="After 7% exit costs" />
                <Card label="Cum. Cashflow" value={fmtFull(r.cumulativeCashflow)} color={r.cumulativeCashflow >= 0 ? "#22c55e" : "#ef4444"} />
              </div>
            </div>
          )}

          {/* PITI DETAIL */}
          {tab === "piti detail" && (
            <div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
                <Card label="P&I" value={`$${r.basePImt.toLocaleString()}/mo`} />
                <Card label="Property Tax" value={`$${r.propTaxMonthly.toLocaleString()}/mo`} sub={`${p.propTaxRatePct}% rate`} />
                <Card label="Insurance" value={`$${r.insuranceMonthly.toLocaleString()}/mo`} color="#f59e0b" />
                {p.downPct < 20 && <Card label="PMI" value={`$${r.initialPMI.toLocaleString()}/mo`} sub={`Ends Mo.${r.pmiCancelMonth ?? "?"}`} color="#ef4444" />}
                {p.hoaMonthly > 0 && <Card label="HOA" value={`$${p.hoaMonthly.toLocaleString()}/mo`} />}
              </div>
              {[
                { label: "Principal & Interest", mo: `$${r.basePImt.toLocaleString()}/mo`, detail: `${p.mortgageTerm}-yr fixed at ${(p.mortgageRate * 100).toFixed(2)}% on a ${fmt(r.loanAmount)} loan (${p.downPct}% down on ${fmt(p.purchasePrice)}).` },
                { label: "Property Tax", mo: `$${r.propTaxMonthly.toLocaleString()}/mo ($${Math.round(r.propTaxMonthly * 12).toLocaleString()}/yr)`, detail: `Estimated at ${p.propTaxRatePct}% of purchase price annually. Actual rates vary by county — check your local property appraiser's website for the exact millage rate. If you homestead the property, you may qualify for exemptions that reduce your taxable value.` },
                { label: "Homeowners Insurance", mo: `$${r.insuranceMonthly.toLocaleString()}/mo ($${p.insuranceAnnual.toLocaleString()}/yr)`, detail: `Estimated at $${p.insuranceAnnual.toLocaleString()}/yr. Rates vary significantly by location, coverage level, roof age, and proximity to flood zones. Get actual quotes before closing. If you convert to a rental, switch to a landlord/dwelling policy — standard homeowners policies typically do not cover tenant-occupied properties.` },
                ...(p.downPct < 20 ? [{ label: "PMI — Private Mortgage Insurance", mo: `$${r.initialPMI.toLocaleString()}/mo`, detail: `Required because your down payment is less than 20%. PMI automatically cancels when your loan balance reaches 78% of the original purchase price (${fmt(p.purchasePrice * 0.78)}) — estimated at month ${r.pmiCancelMonth ?? "?"} (${r.pmiCancelMonth ? (r.pmiCancelMonth / 12).toFixed(1) : "?"} years). You can request early cancellation at 80% LTV. Extra principal payments accelerate removal.` }] : []),
                ...(p.hoaMonthly > 0 ? [{ label: "HOA", mo: `$${p.hoaMonthly.toLocaleString()}/mo`, detail: `HOA fees vary widely by community and amenities. Verify the exact amount and confirm the HOA permits rentals before purchasing if you plan to lease the property.` }] : []),
              ].map(({ label, mo, detail }) => (
                <div key={label} style={{ marginBottom: 12, padding: "14px 16px", background: "#080f18", borderRadius: 8, border: "1px solid #122030" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, color: "#7eb8d4", fontSize: 14 }}>{label}</span>
                    <span style={{ color: "#f59e0b", fontWeight: 700, fontSize: 13 }}>{mo}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "#4a7090", lineHeight: 1.7 }}>{detail}</div>
                </div>
              ))}
              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 10, color: "#3a6070", marginBottom: 10, textTransform: "uppercase" }}>Total Monthly PITI + HOA Over Time</div>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={chartData} margin={{ left: 10, right: 10 }}>
                    <defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/><stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02}/></linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#122030" />
                    <XAxis dataKey="year" stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <YAxis tickFormatter={v => `$${v.toLocaleString()}`} stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} domain={['auto', 'auto']} />
                    <Tooltip content={<Tip />} />
                    <Area type="stepAfter" dataKey="PITI+HOA/mo" stroke="#f59e0b" fill="url(#pg)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* CASHFLOW */}
          {tab === "cashflow" && (
            <div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
                <Card label="Total PITI+HOA" value={`$${r.initialTotalPITI.toLocaleString()}/mo`} color="#f59e0b" />
                <Card label="Net Rent (post-vacancy)" value={`$${Math.round(p.rentStart * (1 - p.vacancyPct / 100)).toLocaleString()}/mo`} color="#22c55e" />
                <Card label="Yr2 Monthly CF" value={fmtFull(Math.round((r.buyScenario[2]?.annualCashflow ?? 0) / 12))} color={(r.buyScenario[2]?.annualCashflow ?? 0) >= 0 ? "#22c55e" : "#ef4444"} />
                <Card label={`Cum CF @ Yr${p.holdYears}`} value={fmtFull(r.cumulativeCashflow)} color={r.cumulativeCashflow >= 0 ? "#22c55e" : "#ef4444"} />
              </div>
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 10, color: "#3a6070", marginBottom: 10, textTransform: "uppercase" }}>Annual Cashflow (Year 1 = owner occupied)</div>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={chartData.slice(1)} margin={{ left: 10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#122030" />
                    <XAxis dataKey="year" stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <Tooltip content={<Tip />} />
                    <ReferenceLine y={0} stroke="#3b82f6" strokeDasharray="4 2" />
                    <Bar dataKey="Annual Cashflow" fill="#22c55e" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 10, color: "#3a6070", marginBottom: 10, textTransform: "uppercase" }}>Cumulative Cashflow</div>
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={chartData} margin={{ left: 10, right: 10 }}>
                    <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#22c55e" stopOpacity={0.3}/><stop offset="95%" stopColor="#22c55e" stopOpacity={0.02}/></linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#122030" />
                    <XAxis dataKey="year" stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <YAxis tickFormatter={v => fmt(v)} stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <Tooltip content={<Tip />} />
                    <ReferenceLine y={0} stroke="#3b82f6" strokeDasharray="4 2" />
                    <Area type="monotone" dataKey="Cum Cashflow" stroke="#22c55e" fill="url(#cg)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #1e3a52" }}>
                      {["Yr", "Gross Rent", "Net Rent", "PITI+HOA", "Maint.", "Cashflow", "Cumulative"].map(h => <th key={h} style={{ padding: "6px 7px", color: "#3a6070", textAlign: "right", fontWeight: 400, fontSize: 10, textTransform: "uppercase" }}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {r.buyScenario.slice(1).map((row, i) => (
                      <tr key={row.year} style={{ background: i % 2 === 0 ? "#080f18" : "transparent", borderBottom: "1px solid #0c1820" }}>
                        {[row.year, row.grossAnnualRent, row.netRentIncome, -row.annualOwnershipCost, -row.maintenanceCost, row.annualCashflow, row.cumulativeCashflow].map((v, j) => (
                          <td key={j} style={{ padding: "5px 7px", textAlign: "right", color: j === 0 ? "#4a7090" : j >= 5 ? (v >= 0 ? "#4ade80" : "#f87171") : "#b0cce0" }}>
                            {j === 0 ? v : fmtFull(v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* EQUITY */}
          {tab === "equity" && (
            <div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
                <Card label="Purchase Price" value={fmt(p.purchasePrice)} />
                <Card label={`Value Yr${p.holdYears}`} value={fmt(r.finalHomeValue)} color="#3b82f6" />
                <Card label={`Equity Yr${p.holdYears}`} value={fmt(r.finalEquity)} color="#22c55e" />
                <Card label="Net Proceeds" value={fmt(r.netProceeds)} sub="After 7% exit costs" />
              </div>
              <div style={{ fontSize: 10, color: "#3a6070", marginBottom: 10, textTransform: "uppercase" }}>Home Value vs Loan Balance vs Equity</div>
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={chartData} margin={{ left: 10, right: 10 }}>
                  <defs>
                    <linearGradient id="hv" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/><stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02}/></linearGradient>
                    <linearGradient id="eq" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#22c55e" stopOpacity={0.25}/><stop offset="95%" stopColor="#22c55e" stopOpacity={0.02}/></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#122030" />
                  <XAxis dataKey="year" stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                  <YAxis tickFormatter={v => fmt(v)} stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                  <Tooltip content={<Tip />} />
                  <Legend wrapperStyle={{ color: "#5a8aaa", fontSize: 11 }} />
                  <Area type="monotone" dataKey="Home Value" stroke="#3b82f6" fill="url(#hv)" strokeWidth={2} />
                  <Area type="monotone" dataKey="Equity" stroke="#22c55e" fill="url(#eq)" strokeWidth={2} />
                  <Line type="monotone" dataKey="Loan Balance" stroke="#ef4444" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* COMPARISON */}
          {tab === "comparison" && (
            <div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
                <Card label="Buy Net Gain" value={fmtFull(r.totalBuyGain)} sub={`Equity + CF − ${fmt(r.totalCash)}`} color={r.totalBuyGain > 0 ? "#22c55e" : "#ef4444"} />
                <Card label="Invest Net Gain" value={fmtFull(r.totalRentGain)} sub={`${fmt(r.totalCash)} @ ${p.marketReturn}%`} color="#f59e0b" />
              </div>
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 10, color: "#3a6070", marginBottom: 10, textTransform: "uppercase" }}>Equity vs Market Portfolio</div>
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={chartData} margin={{ left: 10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#122030" />
                    <XAxis dataKey="year" stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <YAxis tickFormatter={v => fmt(v)} stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <Tooltip content={<Tip />} />
                    <Legend wrapperStyle={{ color: "#5a8aaa", fontSize: 11 }} />
                    <Line type="monotone" dataKey="Equity" stroke="#22c55e" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="Market Portfolio" stroke="#f59e0b" strokeWidth={2.5} dot={false} strokeDasharray="6 3" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <div style={{ background: "#071a0e", border: "1px solid #166534", borderRadius: 10, padding: 16 }}>
                  <div style={{ color: "#4ade80", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>🏡 Buy &amp; Rent Strategy</div>
                  {[["Home Value @ Sale", fmtFull(r.finalHomeValue)], ["− Loan Balance", fmtFull(-r.buyScenario[p.holdYears].loanBalance)], ["= Gross Equity", fmtFull(r.finalEquity)], ["− Selling Costs 7%", fmtFull(-r.exitCosts)], ["= Net Proceeds", fmtFull(r.netProceeds)], ["+ Cum. Cashflow", fmtFull(r.cumulativeCashflow)], ["− Cash Invested", fmtFull(-r.totalCash)]].map(([k, v]) => (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid #0e1d0e", fontSize: 12 }}>
                      <span style={{ color: "#4a7060" }}>{k}</span><span style={{ color: v.includes("-") ? "#f87171" : "#86efac", fontWeight: 600 }}>{v}</span>
                    </div>
                  ))}
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", fontSize: 15, fontWeight: 700, borderTop: "1px solid #1a4030", marginTop: 4 }}>
                    <span style={{ color: "#86efac" }}>NET GAIN</span>
                    <span style={{ color: r.totalBuyGain >= 0 ? "#4ade80" : "#f87171" }}>{fmtFull(r.totalBuyGain)}</span>
                  </div>
                </div>
                <div style={{ background: "#1a0f07", border: "1px solid #92400e", borderRadius: 10, padding: 16 }}>
                  <div style={{ color: "#fbbf24", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>📈 Rent + Invest Strategy</div>
                  {[[`${fmt(r.totalCash)} portfolio @ ${p.marketReturn}%`, fmtFull(r.finalMarketValue)], ["− Cash Invested", fmtFull(-r.totalCash)]].map(([k, v]) => (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid #1a1005", fontSize: 12 }}>
                      <span style={{ color: "#6a5040" }}>{k}</span><span style={{ color: v.includes("-") ? "#f87171" : "#fde68a", fontWeight: 600 }}>{v}</span>
                    </div>
                  ))}
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", fontSize: 15, fontWeight: 700, borderTop: "1px solid #4a2a10", marginTop: 4 }}>
                    <span style={{ color: "#fde68a" }}>NET GAIN</span><span style={{ color: "#fbbf24" }}>{fmtFull(r.totalRentGain)}</span>
                  </div>
                  <div style={{ marginTop: 10, fontSize: 10, color: "#4a3520", lineHeight: 1.6, padding: "7px 8px", background: "#0a0704", borderRadius: 5 }}>
                    Compares whether leveraged real estate equity beats investing the same {fmt(r.totalCash)} cash in the market.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AMORTIZATION */}
          {tab === "amortization" && (
            <div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
                <Card label="Loan" value={fmt(r.loanAmount)} />
                <Card label="Monthly P&I" value={`$${r.basePImt.toLocaleString()}`} sub={p.extraPrincipal > 0 ? `+$${p.extraPrincipal} extra` : "No extra"} />
                <Card label="Full Payoff" value={`${(r.termMos / 12).toFixed(1)} yrs`} color="#22c55e" />
                <Card label="Total Interest" value={fmt(r.amort[r.amort.length - 1]?.totalInterest ?? 0)} color="#ef4444" />
              </div>
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 10, color: "#3a6070", marginBottom: 10, textTransform: "uppercase" }}>Annual Principal vs Interest</div>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={Array.from({ length: Math.min(p.holdYears, Math.ceil(r.amort.length / 12)) }, (_, yr) => {
                    const sl = r.amort.slice(yr * 12, Math.min((yr + 1) * 12, r.amort.length));
                    return { year: yr + 1, "Principal": Math.round(sl.reduce((s, m) => s + m.principalPmt, 0)), "Interest": Math.round(sl.reduce((s, m) => s + m.interestPmt, 0)) };
                  })} margin={{ left: 10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#122030" />
                    <XAxis dataKey="year" stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} stroke="#2a4a60" tick={{ fill: "#4a7090", fontSize: 11 }} />
                    <Tooltip content={<Tip />} />
                    <Legend wrapperStyle={{ color: "#5a8aaa", fontSize: 11 }} />
                    <Bar dataKey="Principal" stackId="a" fill="#22c55e" />
                    <Bar dataKey="Interest" stackId="a" fill="#ef4444" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #1e3a52" }}>
                      {["Year", "Ann. Principal", "Ann. Interest", "Loan Balance", "Cum. Interest"].map(h => <th key={h} style={{ padding: "6px 8px", color: "#3a6070", textAlign: "right", fontWeight: 400, fontSize: 10, textTransform: "uppercase" }}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.min(p.holdYears, Math.ceil(r.amort.length / 12)) }, (_, yr) => {
                      const sl = r.amort.slice(yr * 12, Math.min((yr + 1) * 12, r.amort.length));
                      const last = sl[sl.length - 1];
                      return (
                        <tr key={yr} style={{ background: yr % 2 === 0 ? "#080f18" : "transparent", borderBottom: "1px solid #0c1820" }}>
                          <td style={{ padding: "5px 8px", textAlign: "right", color: "#4a7090" }}>{yr + 1}</td>
                          <td style={{ padding: "5px 8px", textAlign: "right", color: "#4ade80" }}>{fmtFull(Math.round(sl.reduce((s, m) => s + m.principalPmt, 0)))}</td>
                          <td style={{ padding: "5px 8px", textAlign: "right", color: "#f87171" }}>{fmtFull(Math.round(sl.reduce((s, m) => s + m.interestPmt, 0)))}</td>
                          <td style={{ padding: "5px 8px", textAlign: "right", color: "#b0cce0" }}>{fmtFull(Math.round(last?.balance ?? 0))}</td>
                          <td style={{ padding: "5px 8px", textAlign: "right", color: "#fbbf24" }}>{fmtFull(Math.round(last?.totalInterest ?? 0))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
      <style>{`input[type=range]{-webkit-appearance:none;background:transparent;width:100%}input[type=range]::-webkit-slider-runnable-track{height:3px;background:#1a3040;border-radius:2px}input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:#3b82f6;margin-top:-5.5px;cursor:pointer}*{box-sizing:border-box}::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-track{background:#060d14}::-webkit-scrollbar-thumb{background:#1a3040;border-radius:3px}input[type=number]::-webkit-inner-spin-button{opacity:0.4}`}</style>
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [property, setProperty] = useState(null);
  if (!property) return <SetupScreen onStart={setProperty} />;
  return <AnalysisScreen property={property} onBack={() => setProperty(null)} />;
}
