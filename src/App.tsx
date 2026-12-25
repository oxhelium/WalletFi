import { useState } from "react";
import { Wallet, Plus, KeyRound, ShieldCheck, Network, Coins, Users } from "lucide-react";
import { createRecoveryPhrase, deriveAccount, getBackupChallenge, validateRecoveryPhrase, verifyBackupChallenge } from "./walletfi/accounts/hd-wallet";

type Mode = "welcome" | "import" | "create" | "verify" | "wallet";

export default function App() {
  const [mode, setMode] = useState<Mode>("welcome");
  const [phrase, setPhrase] = useState("");
  const [challenge, setChallenge] = useState<{positions:number[];words:string[]}|null>(null);
  const [answers, setAnswers] = useState(["","","",""]);
  const [address, setAddress] = useState("");

  function generate() {
    const next = createRecoveryPhrase();
    setPhrase(next);
    setMode("create");
  }
  function openImported() {
    if (!validateRecoveryPhrase(phrase)) return alert("১২টি সঠিক recovery word দিন।");
    setAddress(deriveAccount(phrase).address);
    setMode("wallet");
  }
  function backupAndContinue() {
    setChallenge(getBackupChallenge(phrase));
    setMode("verify");
  }
  function finishBackup() {
    if (!challenge || !verifyBackupChallenge(phrase, challenge.positions, answers)) return alert("শব্দগুলো সঠিক হয়নি। আবার চেষ্টা করুন।");
    setAddress(deriveAccount(phrase).address);
    setMode("wallet");
  }
  function skipBackup() {
    setAddress(deriveAccount(phrase).address);
    setMode("wallet");
  }

  return <main className="shell">
    <header className="topbar"><div className="brand"><span className="brand-icon"><Wallet size={21}/></span><b>WalletFi</b></div><span className="pill">EVM Wallet · Development</span></header>
    {mode === "welcome" && <section className="hero">
      <div className="orb"><Wallet size={42}/></div><p className="eyebrow">YOUR KEYS. YOUR ASSETS.</p><h1>Welcome to <em>WalletFi</em></h1><p className="muted">একটি নিরাপদ self-custody EVM wallet দিয়ে শুরু করুন।</p>
      <div className="choice-grid">
        <button className="choice" onClick={()=>{setPhrase("");setMode("import")}}><KeyRound/><strong>আগের Wallet খুলুন</strong><span>১২ শব্দের recovery phrase দিয়ে import করুন</span></button>
        <button className="choice" onClick={generate}><Plus/><strong>নতুন Wallet তৈরি করুন</strong><span>নতুন ১২ শব্দের phrase generate করুন</span></button>
      </div>
      <p className="fine"><ShieldCheck size={14}/> Recovery phrase এই ডিভাইসেই তৈরি হয়।</p>
    </section>}
    {mode === "import" && <section className="panel narrow"><button className="back" onClick={()=>setMode("welcome")}>← Back</button><KeyRound/><h2>আগের Wallet খুলুন</h2><p className="muted">আপনার ১২টি recovery word সঠিক ক্রমে লিখুন।</p><textarea value={phrase} onChange={e=>setPhrase(e.target.value)} placeholder="word1 word2 word3 ... word12" rows={4}/><button className="primary" onClick={openImported}>Import Wallet</button></section>}
    {mode === "create" && <section className="panel narrow"><button className="back" onClick={()=>setMode("welcome")}>← Back</button><ShieldCheck/><h2>আপনার Recovery Phrase</h2><p className="warning">এই ১২টি শব্দ offline-এ নিরাপদ স্থানে লিখে রাখুন। কাউকে দেবেন না। হারালে Wallet পুনরুদ্ধার করা যাবে না।</p><div className="words">{phrase.split(" ").map((word,i)=><div key={i}><small>{i+1}</small><b>{word}</b></div>)}</div><div className="actions"><button className="secondary" onClick={backupAndContinue}>Backup করেছি</button><button className="primary" onClick={skipBackup}>Skip</button></div><p className="fine">Skip করলে verification হবে না। Phrase নিরাপদে backup করা আপনার দায়িত্ব।</p></section>}
    {mode === "verify" && challenge && <section className="panel narrow"><h2>Recovery Phrase যাচাই</h2><p className="muted">আপনার phrase থেকে চাওয়া ৪টি position-এর শব্দ নির্বাচন/লিখুন।</p>{challenge.positions.map((p,i)=><label className="field" key={p}>শব্দ #{p+1}<select value={answers[i]} onChange={e=>setAnswers(old=>old.map((v,j)=>j===i?e.target.value:v))}><option value="">শব্দ নির্বাচন করুন</option>{phrase.split(" ").map((word,idx)=><option key={idx} value={word}>{word}</option>)}</select></label>)}<button className="primary" onClick={finishBackup}>Verify & Open Wallet</button></section>}
    {mode === "wallet" && <section className="panel"><div className="wallet-head"><div><p className="eyebrow">WALLET READY</p><h2>Your Wallet</h2></div><span className="success">Local account derived</span></div><div className="address"><small>Account 1 · EVM address</small><code>{address}</code></div><div className="feature-grid"><div><Users/><b>Multi-account</b><small>HD account management</small></div><div><Network/><b>Networks</b><small>Add any EVM network</small></div><div><Coins/><b>Tokens</b><small>Custom contract tokens</small></div></div><p className="warning">এটি প্রাথমিক UI scaffold। Encrypted vault, balance indexing, transaction signing এবং WalletConnect পরবর্তী ধাপে যুক্ত হবে। বাস্তব funds ব্যবহার করবেন না।</p></section>}
    <footer>WalletFi · Self-custody first · Never share your recovery phrase</footer>
  </main>;
}