import { useEffect, useMemo, useState } from "react";
import { Copy, RefreshCw, ShieldCheck, Send, Eye, EyeOff } from "lucide-react";
import { deriveTonWallet, getTonBalance, sendTonTransfer, type TonNetwork } from "./ton-wallet";

interface Props {
  mnemonic?: string;
  sharedMnemonic?: string;
  onNotice: (message: string) => void;
}

export default function TonWalletPanel({ mnemonic, sharedMnemonic, onNotice }: Props) {
  const [network,setNetwork]=useState<TonNetwork>("mainnet");
  const [address,setAddress]=useState("");
  const [balance,setBalance]=useState("—");
  const [loading,setLoading]=useState(false);
  const [showPhrase,setShowPhrase]=useState(false);
  const [recipient,setRecipient]=useState("");
  const [amount,setAmount]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [sending,setSending]=useState(false);
  const [useUnified,setUseUnified]=useState(false);
  const selectedMnemonic=useUnified&&sharedMnemonic?sharedMnemonic:mnemonic;
  const words=useMemo(()=>selectedMnemonic?.split(/\s+/).filter(Boolean)??[],[selectedMnemonic]);
  const isLegacy=words.length===24;
  const explorer=network==="mainnet"?"https://tonviewer.com/":"https://testnet.tonviewer.com/";

  useEffect(()=>{
    let live=true;
    if(!selectedMnemonic){setAddress("");setBalance("—");return;}
    deriveTonWallet(selectedMnemonic).then(async result=>{
      if(!live)return;
      setAddress(result.address);
      try{const value=await getTonBalance(result.address,network);if(live)setBalance(value);}
      catch{if(live)setBalance("RPC unavailable");}
    }).catch(()=>{if(live){setAddress("");setBalance("Invalid recovery phrase");}});
    return()=>{live=false;};
  },[selectedMnemonic,network]);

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
    if(!selectedMnemonic)return;setSending(true);
    try{await sendTonTransfer(selectedMnemonic,network,recipient,amount);setRecipient("");setAmount("");setConfirmed(false);onNotice("TON transfer broadcast request sent. Verify its status in TON Explorer; broadcast does not guarantee confirmation.");await refresh();}
    catch(e){onNotice(e instanceof Error?e.message:"TON transfer failed.");}
    finally{setSending(false);}
  }

  return <div className="tab-content ton-wallet">
    <div className="row-between"><div><h3>TON · Gram Network</h3><p className="muted">One WalletFi recovery phrase · Wallet V4R2 · Mainnet and Testnet</p></div><span className="toggle on">TON enabled</span></div>
    {mnemonic&&mnemonic.trim().split(/\s+/).length===24&&sharedMnemonic&&<div className="warning-card">
      <b>Legacy TON wallet detected</b>
      <p className="muted">This device has an older separate 24-word TON wallet. It is preserved so existing TON funds remain accessible. You can switch to the unified WalletFi 12-word phrase; the resulting TON address will be different.</p>
      <button className="secondary" onClick={()=>{setUseUnified(v=>!v);setShowPhrase(false);}}>{useUnified?"Use previous TON wallet":"Use unified WalletFi recovery phrase"}</button>
    </div>}
    {!selectedMnemonic&&<div className="approval-card"><p className="muted">Unlock your WalletFi vault to derive your TON account from the shared recovery phrase.</p></div>}
    {selectedMnemonic&&<>
      <div className="asset-network">
        <div className="row-between"><b>TON balance</b><button className="icon-button" disabled={loading} onClick={refresh}><RefreshCw size={14}/></button></div>
        <div className="ton-balance">{balance} <b>TON</b></div><small className="muted">Network: {network==="mainnet"?"Mainnet":"Testnet"}</small>
        <label className="field">TON Network<select value={network} onChange={e=>setNetwork(e.target.value as TonNetwork)}><option value="mainnet">TON Mainnet · Gram</option><option value="testnet">TON Testnet</option></select></label>
        <div className="address"><small>Wallet V4R2 · {isLegacy&&!useUnified?"Legacy 24-word account":"Shared WalletFi 12-word account"}</small><code>{address||"Deriving address…"}</code><button className="copy-button" disabled={!address} onClick={()=>copy(address)}><Copy size={13}/> Copy address</button><a href={explorer+"address/"+address} target="_blank" rel="noreferrer">Open in TON Explorer ↗</a></div>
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
        <div className="row-between"><h3><ShieldCheck size={16}/> Shared Recovery Phrase</h3><button className="icon-button" onClick={()=>setShowPhrase(v=>!v)}>{showPhrase?<EyeOff size={15}/>:<Eye size={15}/>}</button></div>
        <p className="muted">The same WalletFi recovery phrase derives your EVM and TON accounts. Store it offline; never share it with websites or support staff.</p>
        {showPhrase&&<div className="words">{words.map((word,index)=><div key={index}><small>{index+1}</small><b>{word}</b></div>)}</div>}
        <button className="secondary" onClick={()=>copy(words.join(" "))}><Copy size={14}/> Copy recovery phrase</button>
      </div>
    </>}
    <p className="fine">TON uses the multichain BIP-39 derivation path m/44'/607'/0'. Legacy TON-native 24-word phrases remain supported for older vaults.</p>
  </div>;
}
