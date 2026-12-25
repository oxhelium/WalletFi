import { useEffect, useMemo, useState } from "react";
import { Copy, RefreshCw, ShieldCheck, Send, Wallet, Eye, EyeOff } from "lucide-react";
import { deriveTonWallet, generateTonMnemonic, getTonBalance, sendTonTransfer, validateTonMnemonic, type TonNetwork } from "./ton-wallet";

interface Props { mnemonic?: string; onSaveMnemonic: (mnemonic: string) => Promise<void>; onNotice: (message: string) => void; }

export default function TonWalletPanel({ mnemonic, onSaveMnemonic, onNotice }: Props) {
  const [network,setNetwork]=useState<TonNetwork>("mainnet");
  const [address,setAddress]=useState("");
  const [balance,setBalance]=useState("—");
  const [loading,setLoading]=useState(false);
  const [importWords,setImportWords]=useState("");
  const [showPhrase,setShowPhrase]=useState(false);
  const [recipient,setRecipient]=useState("");
  const [amount,setAmount]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [sending,setSending]=useState(false);
  const [newPhrase,setNewPhrase]=useState<string[]>([]);
  const words=useMemo(()=>mnemonic?.split(/\s+/).filter(Boolean)??[],[mnemonic]);
  const explorer=network==="mainnet"?"https://tonviewer.com/":"https://testnet.tonviewer.com/";

  useEffect(()=>{
    let live=true;
    if(!mnemonic){setAddress("");setBalance("—");return;}
    deriveTonWallet(mnemonic).then(async result=>{
      if(!live)return;
      setAddress(result.address);
      try{const value=await getTonBalance(result.address,network);if(live)setBalance(value);}
      catch{if(live)setBalance("RPC unavailable");}
    }).catch(()=>{if(live){setAddress("");setBalance("Invalid TON recovery phrase");}});
    return()=>{live=false;};
  },[mnemonic,network]);

  async function createWallet(){
    setLoading(true);
    try{const generated=await generateTonMnemonic();await onSaveMnemonic(generated.join(" "));setNewPhrase(generated);setShowPhrase(true);onNotice("TON wallet created. Back up its separate 24-word recovery phrase offline.");}
    catch(e){onNotice(e instanceof Error?e.message:"Could not create TON wallet.");}
    finally{setLoading(false);}
  }
  async function importWallet(){
    setLoading(true);
    try{if(!(await validateTonMnemonic(importWords)))throw new Error("Enter a valid TON 24-word mnemonic.");await onSaveMnemonic(importWords);setImportWords("");setNewPhrase([]);setShowPhrase(false);onNotice("TON wallet imported and encrypted in the local vault.");}
    catch(e){onNotice(e instanceof Error?e.message:"TON wallet import failed.");}
    finally{setLoading(false);}
  }
  async function refresh(){
    if(!address)return;setLoading(true);
    try{setBalance(await getTonBalance(address,network));onNotice("TON balance refreshed.");}
    catch(e){onNotice(e instanceof Error?e.message:"TON RPC request failed.");}
    finally{setLoading(false);}
  }
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);onNotice("Copied to clipboard.");}
    catch{onNotice("Clipboard access is unavailable in this browser.");}
  }
  async function send(){
    if(!mnemonic)return;setSending(true);
    try{await sendTonTransfer(mnemonic,network,recipient,amount);setRecipient("");setAmount("");setConfirmed(false);onNotice("TON transfer broadcast request sent. Verify its status in TON Explorer; broadcast does not guarantee confirmation.");await refresh();}
    catch(e){onNotice(e instanceof Error?e.message:"TON transfer failed.");}
    finally{setSending(false);}
  }

  return <div className="tab-content ton-wallet">
    <div className="row-between"><div><h3>TON · Gram Network</h3><p className="muted">Native TON wallet · Wallet V4R2 · Mainnet and Testnet</p></div><span className="toggle on">TON enabled</span></div>
    {!mnemonic&&<div className="approval-card">
      <h3>Set up your TON wallet</h3>
      <p className="muted">TON uses its own 24-word mnemonic. It is separate from the EVM 12-word phrase and is encrypted with your WalletFi vault password.</p>
      <button className="primary" disabled={loading} onClick={createWallet}><Wallet size={15}/> {loading?"Creating…":"Create TON wallet"}</button>
      <label className="field">Or import an existing TON 24-word phrase<textarea rows={4} value={importWords} onChange={e=>setImportWords(e.target.value)} placeholder="Enter 24 TON recovery words"/></label>
      <button className="secondary" disabled={loading||!importWords.trim()} onClick={importWallet}>Validate & Import TON wallet</button>
    </div>}
    {mnemonic&&<>
      <label className="field">TON Network<select value={network} onChange={e=>setNetwork(e.target.value as TonNetwork)}><option value="mainnet">TON Mainnet · Gram</option><option value="testnet">TON Testnet</option></select></label>
      <div className="asset-network">
        <div className="row-between"><b>TON balance</b><button className="icon-button" disabled={loading} onClick={refresh}><RefreshCw size={14}/></button></div>
        <div className="ton-balance">{balance} <b>TON</b></div><small className="muted">Network: {network==="mainnet"?"Mainnet":"Testnet"}</small>
        <div className="address"><small>Wallet V4R2 · Non-bounceable address</small><code>{address||"Deriving address…"}</code><button className="copy-button" disabled={!address} onClick={()=>copy(address)}><Copy size={13}/> Copy address</button><a href={explorer+"address/"+address} target="_blank" rel="noreferrer">Open in TON Explorer ↗</a></div>
      </div>
      <div className="approval-card">
        <h3><Send size={16}/> Send TON</h3>
        <label className="field">Recipient TON address<input value={recipient} onChange={e=>{setRecipient(e.target.value);setConfirmed(false);}} placeholder="UQ… / EQ…"/></label>
        <label className="field">Amount in TON<input inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value);setConfirmed(false);}} placeholder="0.1"/></label>
        <label className="confirm-send"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I checked the recipient, network and amount. I understand this transfer is irreversible.</label>
        <button className="primary" disabled={sending||!recipient||!amount||!confirmed||!address} onClick={send}>{sending?"Broadcasting…":"Review & Send TON"}</button>
        <p className="warning">WalletFi keeps a 0.06 TON fee reserve. Always verify the destination and network before confirming. A broadcast response is not proof of final confirmation.</p>
      </div>
      <div className="approval-card">
        <div className="row-between"><h3><ShieldCheck size={16}/> TON Recovery Phrase</h3><button className="icon-button" onClick={()=>setShowPhrase(v=>!v)}>{showPhrase?<EyeOff size={15}/>:<Eye size={15}/>}</button></div>
        <p className="muted">This 24-word phrase controls your TON funds. Store it offline and never share it with websites, support staff or anyone else.</p>
        {showPhrase&&<div className="words">{(newPhrase.length?newPhrase:words).map((word,index)=><div key={index}><small>{index+1}</small><b>{word}</b></div>)}</div>}
        <button className="secondary" onClick={()=>copy((newPhrase.length?newPhrase:words).join(" "))}><Copy size={14}/> Copy recovery phrase</button>
      </div>
    </>}
    <p className="fine">Native TON balance and transfers are enabled. Jetton/NFT operations, swaps, staking and WalletFi-as-a-TON-Connect-wallet require additional integrations and are not represented as enabled here.</p>
  </div>;
}
