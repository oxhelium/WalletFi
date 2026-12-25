import { useEffect, useMemo, useState } from "react";
import { Wallet, Plus, KeyRound, ShieldCheck, Eye, EyeOff, Copy, LockKeyhole, LogOut, UserRound, ChevronDown } from "lucide-react";
import { createRecoveryPhrase, deriveAccount, getBackupChallenge, validateRecoveryPhrase, verifyBackupChallenge } from "./walletfi/accounts/hd-wallet";
import { encryptVault, decryptVault } from "./walletfi/security/vault-crypto";
import { IndexedDbVaultStore } from "./walletfi/storage/indexeddb-store";
import type { VaultPayload } from "./walletfi/storage/vault-contract";
import type { WalletAccount } from "./walletfi/types";

type Mode = "loading" | "welcome" | "import" | "create" | "verify" | "password" | "unlock" | "wallet";
type Purpose = "create" | "import";
const store = new IndexedDbVaultStore();

export default function App() {
  const [mode,setMode]=useState<Mode>("loading");
  const [hasVault,setHasVault]=useState(false);
  const [phrase,setPhrase]=useState("");
  const [purpose,setPurpose]=useState<Purpose>("create");
  const [challenge,setChallenge]=useState<{positions:number[];words:string[]}|null>(null);
  const [answers,setAnswers]=useState(["","","",""]);
  const [password,setPassword]=useState("");
  const [confirmPassword,setConfirmPassword]=useState("");
  const [unlockPassword,setUnlockPassword]=useState("");
  const [accounts,setAccounts]=useState<WalletAccount[]>([]);
  const [activeIndex,setActiveIndex]=useState(0);
  const [profileOpen,setProfileOpen]=useState(false);
  const [revealPassword,setRevealPassword]=useState("");
  const [phraseVisible,setPhraseVisible]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [walletPhrase,setWalletPhrase]=useState("");

  useEffect(()=>{ let alive=true; store.read().then(record=>{if(alive){setHasVault(!!record);setMode("welcome");}}).catch(()=>{if(alive){setNotice("Local wallet storage is unavailable in this browser.");setMode("welcome");}}); return ()=>{alive=false;}; },[]);
  const active=accounts[activeIndex] ?? accounts[0];
  const words=useMemo(()=>phrase.trim().split(/\s+/).filter(Boolean),[phrase]);

  function beginCreate(){
    const next=createRecoveryPhrase();setPhrase(next);setPurpose("create");setChallenge(null);setAnswers(["","","",""]);setMode("create");
  }
  function beginImport(){setPhrase("");setPurpose("import");setMode("import");}
  function continueImport(){
    if(!validateRecoveryPhrase(phrase)){setNotice("১২টি সঠিক recovery word সঠিক ক্রমে লিখুন।");return;}
    setNotice("");setMode("password");
  }
  function beginBackup(){
    setChallenge(getBackupChallenge(phrase));setAnswers(["","","",""]);setMode("verify");
  }
  function verifyBackup(){
    if(!challenge || !verifyBackupChallenge(phrase,challenge.positions,answers)){setNotice("চারটি শব্দের নির্বাচন সঠিক হয়নি।");return;}
    setNotice("");setMode("password");
  }
  async function saveNewVault(){
    if(password.length<10){setNotice("কমপক্ষে ১০ অক্ষরের শক্তিশালী password দিন।");return;}
    if(password!==confirmPassword){setNotice("দুটি password মিলছে না।");return;}
    if(!validateRecoveryPhrase(phrase)){setNotice("Recovery phrase invalid.");return;}
    setBusy(true);
    try{
      const first=deriveAccount(phrase,0);
      const payload:VaultPayload={recoveryPhrase:phrase.trim().toLowerCase(),accounts:[{index:0,label:"Account 1"}]};
      await store.write(await encryptVault(payload,password));
      setWalletPhrase(payload.recoveryPhrase);setAccounts([first]);setActiveIndex(0);setHasVault(true);setPassword("");setConfirmPassword("");setNotice("");setMode("wallet");
    }catch(e){setNotice(e instanceof Error?e.message:"Wallet save failed.");}
    finally{setBusy(false);}
  }
  async function unlockExisting(){
    setBusy(true);
    try{
      const record=await store.read();
      if(!record)throw new Error("এই ডিভাইসে কোনো saved wallet পাওয়া যায়নি।");
      const payload=await decryptVault(record,unlockPassword);
      if(!validateRecoveryPhrase(payload.recoveryPhrase))throw new Error("Vault recovery data invalid.");
      const restored=payload.accounts.map(a=>({...deriveAccount(payload.recoveryPhrase,a.index),label:a.label}));
      setWalletPhrase(payload.recoveryPhrase);setAccounts(restored.length?restored:[deriveAccount(payload.recoveryPhrase)]);setActiveIndex(0);setUnlockPassword("");setNotice("");setMode("wallet");
    }catch(e){setNotice(e instanceof Error?e.message:"Wallet unlock failed.");}
    finally{setBusy(false);}
  }
  async function persistAccounts(next:WalletAccount[]){
    const record=await store.read();
    if(!record)throw new Error("Wallet vault missing. Please unlock again.");
    const payload=await decryptVault(record,unlockPasswordForSession.current);
    await store.write(await encryptVault({...payload,accounts:next.map(a=>({index:a.index,label:a.label}))},unlockPasswordForSession.current));
    setAccounts(next);
  }
  const unlockPasswordForSession={current:""};
  async function addAccount(){
    const nextIndex=Math.max(-1,...accounts.map(a=>a.index))+1;
    const next=[...accounts,deriveAccount(walletPhrase,nextIndex)];
    setAccounts(next);setActiveIndex(next.length-1);
    setNotice("নতুন account এই session-এ তৈরি হয়েছে। স্থায়ীভাবে রাখতে Profile → Save accounts ব্যবহার করুন।");
  }
  async function saveAccountList(){
    const pass=window.prompt("Vault password দিয়ে account list save করুন:");
    if(!pass)return;
    setBusy(true);
    try{
      const record=await store.read();if(!record)throw new Error("Wallet vault not found.");
      const payload=await decryptVault(record,pass);
      await store.write(await encryptVault({...payload,accounts:accounts.map(a=>({index:a.index,label:a.label}))},pass));
      setNotice("Account list encrypted vault-এ সংরক্ষিত হয়েছে।");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not save accounts.");}
    finally{setBusy(false);}
  }
  async function revealPhrase(){
    setBusy(true);
    try{
      const record=await store.read();if(!record)throw new Error("Vault not found.");
      const payload=await decryptVault(record,revealPassword);
      setWalletPhrase(payload.recoveryPhrase);setPhraseVisible(true);setRevealPassword("");setNotice("Phrase কাউকে দেখাবেন না। নিরাপদ স্থানে backup নিন।");
    }catch(e){setNotice(e instanceof Error?e.message:"Password verification failed.");}
    finally{setBusy(false);}
  }
  async function copyAddress(){
    if(!active)return;
    await navigator.clipboard.writeText(active.address);
    setNotice("Address copied.");
  }
  function closeWallet(){setWalletPhrase("");setPhrase("");setAccounts([]);setPhraseVisible(false);setProfileOpen(false);setMode("welcome");}
  function resetToWelcome(){setNotice("");setMode("welcome");}

  return <main className="shell">
    <header className="topbar"><div className="brand"><span className="brand-icon"><Wallet size={21}/></span><b>WalletFi</b></div><span className="pill">EVM Wallet · Development</span></header>
    {mode==="loading"&&<section className="panel narrow"><p className="muted">Local wallet vault loading…</p></section>}
    {mode==="welcome"&&<section className="hero">
      <div className="orb"><Wallet size={42}/></div><p className="eyebrow">YOUR KEYS. YOUR ASSETS.</p><h1>Welcome to <em>WalletFi</em></h1><p className="muted">একটি self-custody EVM wallet দিয়ে শুরু করুন।</p>
      <div className="choice-grid">
        <button className="choice" onClick={beginImport}><KeyRound/><strong>আগের Wallet খুলুন</strong><span>১২ শব্দের recovery phrase দিয়ে import করুন</span></button>
        <button className="choice" onClick={beginCreate}><Plus/><strong>নতুন Wallet তৈরি করুন</strong><span>নতুন ১২ শব্দের phrase generate করুন</span></button>
      </div>
      {hasVault&&<button className="secondary unlock-existing" onClick={()=>setMode("unlock")}><LockKeyhole size={16}/> এই ডিভাইসের saved wallet খুলুন</button>}
      <p className="fine"><ShieldCheck size={14}/> Recovery phrase ও private key সার্ভারে পাঠানো হয় না।</p>
    </section>}
    {mode==="import"&&<section className="panel narrow"><button className="back" onClick={resetToWelcome}>← Back</button><KeyRound/><h2>আগের Wallet খুলুন</h2><p className="muted">আপনার ১২টি recovery word সঠিক ক্রমে লিখুন।</p><textarea value={phrase} onChange={e=>setPhrase(e.target.value)} placeholder="১২টি word space দিয়ে লিখুন" rows={4} autoCapitalize="none" spellCheck={false}/><button className="primary" onClick={continueImport}>Phrase যাচাই করুন</button></section>}
    {mode==="create"&&<section className="panel narrow"><button className="back" onClick={resetToWelcome}>← Back</button><ShieldCheck/><h2>আপনার Recovery Phrase</h2><p className="warning">এই ১২টি শব্দ offline-এ নিরাপদ স্থানে লিখে রাখুন। কাউকে দেবেন না। হারালে Wallet পুনরুদ্ধার করা যাবে না।</p><div className="words">{words.map((word,i)=><div key={i}><small>{i+1}</small><b>{word}</b></div>)}</div><div className="actions"><button className="secondary" onClick={beginBackup}>Backup করেছি</button><button className="primary" onClick={()=>setMode("password")}>Skip</button></div><p className="fine">Backup করলে পরের ধাপে ৪টি শব্দ যাচাই হবে। Skip করলে verification হবে না।</p></section>}
    {mode==="verify"&&challenge&&<section className="panel narrow"><button className="back" onClick={()=>setMode("create")}>← Back</button><h2>Recovery Phrase যাচাই</h2><p className="muted">নির্দিষ্ট position-এর সঠিক শব্দ dropdown থেকে নির্বাচন করুন।</p>{challenge.positions.map((p,i)=><label className="field" key={p}>শব্দ #{p+1}<select value={answers[i]} onChange={e=>setAnswers(old=>old.map((v,j)=>j===i?e.target.value:v))}><option value="">শব্দ নির্বাচন করুন</option>{words.map((word,idx)=><option key={idx} value={word}>{word}</option>)}</select></label>)}<button className="primary" onClick={verifyBackup}>Verify Backup</button></section>}
    {mode==="password"&&<section className="panel narrow"><button className="back" onClick={()=>setMode(purpose==="create"?"create":"import")}>← Back</button><LockKeyhole/><h2>Wallet password সেট করুন</h2><p className="muted">এই password দিয়ে এই ডিভাইসের encrypted wallet vault খুলবেন। এটি recovery phrase-এর বিকল্প নয়।</p><label className="field">Password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="কমপক্ষে ১০ অক্ষর"/></label><label className="field">Confirm password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="আবার password লিখুন"/></label><button className="primary" disabled={busy} onClick={saveNewVault}>{busy?"Saving…":"Create encrypted wallet"}</button></section>}
    {mode==="unlock"&&<section className="panel narrow"><button className="back" onClick={resetToWelcome}>← Back</button><LockKeyhole/><h2>Saved Wallet খুলুন</h2><label className="field">Wallet password<input type="password" autoComplete="current-password" value={unlockPassword} onChange={e=>setUnlockPassword(e.target.value)} placeholder="আপনার wallet password"/></label><button className="primary" disabled={busy} onClick={unlockExisting}>{busy?"Unlocking…":"Unlock Wallet"}</button><p className="fine">Password ভুলে গেলে recovery phrase দিয়ে নতুন করে import করতে পারবেন।</p></section>}
    {mode==="wallet"&&active&&<section className="panel">
      <div className="wallet-head"><div><p className="eyebrow">WALLET READY</p><h2>My Wallet</h2></div><button className="profile-button" onClick={()=>setProfileOpen(v=>!v)}><UserRound size={16}/> Profile <ChevronDown size={14}/></button></div>
      {profileOpen&&<div className="profile-menu"><button onClick={()=>{setPhraseVisible(false);setRevealPassword("");setNotice("Phrase দেখার জন্য vault password যাচাই করুন।");}}> <Eye size={15}/> Recovery phrase দেখুন</button><label className="field">Password পুনরায় দিন<input type="password" value={revealPassword} onChange={e=>setRevealPassword(e.target.value)} placeholder="Vault password"/></label><button className="secondary" disabled={busy||!revealPassword} onClick={revealPhrase}>Verify & Reveal phrase</button><button onClick={saveAccountList}>Encrypted account list save</button><button onClick={closeWallet}><LogOut size={15}/> Lock wallet</button></div>}
      {phraseVisible&&<div className="secret-box"><div className="row-between"><b>Recovery phrase</b><button className="icon-button" onClick={()=>setPhraseVisible(false)}><EyeOff size={16}/></button></div><div className="words">{walletPhrase.split(" ").map((w,i)=><div key={i}><small>{i+1}</small><b>{w}</b></div>)}</div><p className="warning">এটি সম্পূর্ণ wallet-এর master recovery phrase। কখনো screenshot, chat বা website-এ শেয়ার করবেন না।</p></div>}
      <div className="account-toolbar"><label className="field">Active account<select value={activeIndex} onChange={e=>setActiveIndex(Number(e.target.value))}>{accounts.map((a,i)=><option key={a.id} value={i}>{a.label}</option>)}</select></label><button className="secondary" onClick={addAccount}><Plus size={15}/> Add account</button></div>
      <div className="address"><small>{active.label} · EVM address</small><code>{active.address}</code><button className="copy-button" onClick={copyAddress}><Copy size={14}/> Copy address</button></div>
      <div className="feature-grid"><div><KeyRound/><b>Self-custody</b><small>Encrypted local vault</small></div><div><Wallet/><b>HD Accounts</b><small>{accounts.length} account(s)</small></div><div><ShieldCheck/><b>Recovery</b><small>12-word phrase</small></div></div>
      <p className="warning">এটি development build। Network UI, token assets, balance tracking এবং transaction signing এখনো পরবর্তী milestone। বাস্তব funds রাখবেন না।</p>
    </section>}
    {notice&&<div className="notice" role="status">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
    <footer>WalletFi · Self-custody first · Never share your recovery phrase</footer>
  </main>;
}