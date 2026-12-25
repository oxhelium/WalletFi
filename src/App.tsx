import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Contract, JsonRpcProvider, formatUnits, isAddress, getAddress } from "ethers";
import { Wallet, Plus, KeyRound, ShieldCheck, Eye, EyeOff, Copy, LockKeyhole, LogOut, UserRound, ChevronDown, Network, Coins, RefreshCw, Trash2 } from "lucide-react";
import { createRecoveryPhrase, deriveAccount, getBackupChallenge, validateRecoveryPhrase, verifyBackupChallenge } from "./walletfi/accounts/hd-wallet";
import { encryptVault, decryptVault } from "./walletfi/security/vault-crypto";
import { IndexedDbVaultStore } from "./walletfi/storage/indexeddb-store";
import { inspectErc20Token } from "./walletfi/tokens/erc20";
import type { VaultPayload, WalletTransaction } from "./walletfi/storage/vault-contract";
import type { WalletAccount, EvmNetwork, TrackedToken } from "./walletfi/types";
import { sendWalletAsset } from "./walletfi/transactions/send";
import { scanIncomingErc20Transfers, scanIncomingNativeTransfers } from "./walletfi/transactions/incoming";
import { connectInjectedProvider } from "./walletfi/providers/eip1193";
import QRCode from "qrcode";
import { buildReceiveUri } from "./walletfi/receive/qr";
import { fetchPortfolioPrices, usdValue } from "./walletfi/prices/coingecko";
import type { Eip1193Provider } from "./walletfi/providers/eip1193";
import WalletProviderPanel from "./walletfi/connectors/WalletProviderPanel";
const TonWalletPanel = lazy(() => import("./walletfi/ton/TonWalletPanel"));

type Mode = "loading" | "welcome" | "import" | "create" | "verify" | "password" | "unlock" | "wallet";
type Purpose = "create" | "import";
type Tab = "assets" | "networks" | "tokens" | "send" | "receive" | "history" | "connect" | "dapps" | "ton";
const store = new IndexedDbVaultStore();
const defaults: EvmNetwork[] = [
  {chainId:1,name:"Ethereum",nativeCurrency:{name:"Ether",symbol:"ETH",decimals:18},rpcUrls:["https://cloudflare-eth.com"],blockExplorerUrls:["https://etherscan.io"]},
  {chainId:137,name:"Polygon",nativeCurrency:{name:"POL",symbol:"POL",decimals:18},rpcUrls:["https://polygon-rpc.com"],blockExplorerUrls:["https://polygonscan.com"]},
  {chainId:42161,name:"Arbitrum One",nativeCurrency:{name:"Ether",symbol:"ETH",decimals:18},rpcUrls:["https://arb1.arbitrum.io/rpc"],blockExplorerUrls:["https://arbiscan.io"]},
  {chainId:10,name:"Optimism",nativeCurrency:{name:"Ether",symbol:"ETH",decimals:18},rpcUrls:["https://mainnet.optimism.io"],blockExplorerUrls:["https://optimistic.etherscan.io"]},
  {chainId:8453,name:"Base",nativeCurrency:{name:"Ether",symbol:"ETH",decimals:18},rpcUrls:["https://mainnet.base.org"],blockExplorerUrls:["https://basescan.org"]},
  {chainId:56,name:"BNB Smart Chain",nativeCurrency:{name:"BNB",symbol:"BNB",decimals:18},rpcUrls:["https://bsc-dataseed.binance.org"],blockExplorerUrls:["https://bscscan.com"]},
  {chainId:43114,name:"Avalanche C-Chain",nativeCurrency:{name:"AVAX",symbol:"AVAX",decimals:18},rpcUrls:["https://api.avax.network/ext/bc/C/rpc"],blockExplorerUrls:["https://snowtrace.io"]}
];
const erc20Abi = ["function balanceOf(address) view returns (uint256)"];
export default function App() {
  const [mode,setMode]=useState<Mode>("loading"),[hasVault,setHasVault]=useState(false),[phrase,setPhrase]=useState(""),[purpose,setPurpose]=useState<Purpose>("create");
  const [challenge,setChallenge]=useState<{positions:number[];words:string[]}|null>(null),[answers,setAnswers]=useState(["","","",""]);
  const [password,setPassword]=useState(""),[confirmPassword,setConfirmPassword]=useState(""),[unlockPassword,setUnlockPassword]=useState("");
  const [passwordVisible,setPasswordVisible]=useState(false),[confirmPasswordVisible,setConfirmPasswordVisible]=useState(false),[unlockPasswordVisible,setUnlockPasswordVisible]=useState(false),[revealPasswordVisible,setRevealPasswordVisible]=useState(false);
  const [accounts,setAccounts]=useState<WalletAccount[]>([]),[activeIndex,setActiveIndex]=useState(0),[profileOpen,setProfileOpen]=useState(false);
  const [revealPassword,setRevealPassword]=useState(""),[phraseVisible,setPhraseVisible]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const [walletPhrase,setWalletPhrase]=useState(""),[vaultPassword,setVaultPassword]=useState("");
  const [tonMnemonic,setTonMnemonic]=useState<string|undefined>();
  const [networks,setNetworks]=useState<EvmNetwork[]>(defaults),[tokens,setTokens]=useState<TrackedToken[]>([]),[tab,setTab]=useState<Tab>("assets");
  const [selectedChain,setSelectedChain]=useState(1),[tokenAddress,setTokenAddress]=useState(""),[networkForm,setNetworkForm]=useState({chainId:"",name:"",symbol:"",currencyName:"",rpc:"",explorer:"",decimals:"18"});
  const [balances,setBalances]=useState<Record<string,string>>({}),[loadingBalances,setLoadingBalances]=useState(false);
  const [prices,setPrices]=useState<Record<string,number>>({}),[loadingPrices,setLoadingPrices]=useState(false);
  const [sendNetwork,setSendNetwork]=useState(1),[sendToken,setSendToken]=useState("native"),[recipient,setRecipient]=useState(""),[sendAmount,setSendAmount]=useState(""),[txHash,setTxHash]=useState(""),[sendConfirmed,setSendConfirmed]=useState(false);
  const [receiveNetwork,setReceiveNetwork]=useState(1),[receiveQr,setReceiveQr]=useState("");
  const [wcAccount,setWcAccount]=useState(""),[wcStatus,setWcStatus]=useState("Not connected");
  const [externalProvider,setExternalProvider]=useState<Eip1193Provider|null>(null);
  const [transactions,setTransactions]=useState<WalletTransaction[]>([]),[refreshingHistory,setRefreshingHistory]=useState(false);
  useEffect(()=>{let alive=true;store.read().then(r=>{if(alive){setHasVault(!!r);setMode("welcome");}}).catch(()=>{if(alive){setNotice("Local wallet storage is unavailable.");setMode("welcome");}});return()=>{alive=false;};},[]);
  useEffect(()=>{if(!notice)return;const timeout=window.setTimeout(()=>setNotice(""),5000);return()=>window.clearTimeout(timeout);},[notice]);
  const active=accounts[activeIndex]??accounts[0], words=useMemo(()=>phrase.trim().split(/\s+/).filter(Boolean),[phrase]);
  useEffect(()=>{let cancelled=false;if(!active){setReceiveQr("");return;}try{const uri=buildReceiveUri(active.address,receiveNetwork);QRCode.toDataURL(uri,{errorCorrectionLevel:"M",margin:2,width:240}).then(data=>{if(!cancelled)setReceiveQr(data);}).catch(()=>{if(!cancelled)setReceiveQr("");});}catch{setReceiveQr("");}return()=>{cancelled=true;};},[active?.address,receiveNetwork]);
  function beginCreate(){setPhrase(createRecoveryPhrase());setPurpose("create");setChallenge(null);setAnswers(["","","",""]);setMode("create");}
  function beginImport(){setPhrase("");setPurpose("import");setMode("import");}
  function continueImport(){if(!validateRecoveryPhrase(phrase)){setNotice("Enter all 12 recovery words in the correct order.");return;}setNotice("");setMode("password");}
  function beginBackup(){setChallenge(getBackupChallenge(phrase));setAnswers(["","","",""]);setMode("verify");}
  function verifyBackup(){if(!challenge||!verifyBackupChallenge(phrase,challenge.positions,answers)){setNotice("The four selected words do not match.");return;}setNotice("");setMode("password");}
  async function writeVault(extra: Partial<VaultPayload> = {}) {
    if(!vaultPassword) throw new Error("Vault locked; unlock again to save settings.");
    const record=await store.read();if(!record)throw new Error("Wallet vault not found.");
    const payload=await decryptVault(record,vaultPassword);
    await store.write(await encryptVault({...payload,networks,tokens,...extra},vaultPassword,{allowLegacyPassword:true}));
  }
  async function saveNewVault(){
    if(!/^\d{6}$/.test(password)){setNotice("Password must be exactly 6 numeric digits.");return;}if(password!==confirmPassword){setNotice("The passwords do not match.");return;}
    if(!validateRecoveryPhrase(phrase)){setNotice("Recovery phrase invalid.");return;}setBusy(true);
    try{const first=deriveAccount(phrase,0),payload:VaultPayload={recoveryPhrase:phrase.trim().toLowerCase(),accounts:[{index:0,label:"Account 1"}],networks:defaults,tokens:[]};
      await store.write(await encryptVault(payload,password));setVaultPassword(password);setWalletPhrase(payload.recoveryPhrase);setTonMnemonic(undefined);setAccounts([first]);setActiveIndex(0);setNetworks(defaults);setTokens([]);setTransactions([]);setHasVault(true);setPassword("");setConfirmPassword("");setNotice("");setMode("wallet");
    }catch(e){setNotice(e instanceof Error?e.message:"Wallet save failed.");}finally{setBusy(false);}
  }
  async function unlockExisting(){setBusy(true);try{const record=await store.read();if(!record)throw new Error("No saved wallet was found on this device.");
    const payload=await decryptVault(record,unlockPassword);if(!validateRecoveryPhrase(payload.recoveryPhrase))throw new Error("Vault recovery data invalid.");
    const restored=payload.accounts.map(a=>({...deriveAccount(payload.recoveryPhrase,a.index),label:a.label}));
    setWalletPhrase(payload.recoveryPhrase);setTonMnemonic(payload.tonMnemonic);setAccounts(restored.length?restored:[deriveAccount(payload.recoveryPhrase)]);setActiveIndex(0);setVaultPassword(unlockPassword);
    setNetworks(payload.networks?.length?payload.networks:defaults);setTokens(payload.tokens??[]);setTransactions(payload.transactions??[]);setUnlockPassword("");setNotice("");setMode("wallet");
  }catch(e){setNotice(e instanceof Error?e.message:"Wallet unlock failed.");}finally{setBusy(false);}}
  async function addAccount(){const nextIndex=Math.max(-1,...accounts.map(a=>a.index))+1,next=[...accounts,deriveAccount(walletPhrase,nextIndex)];setAccounts(next);setActiveIndex(next.length-1);try{await writeVault({accounts:next.map(a=>({index:a.index,label:a.label}))});setNotice("The new account was saved to the encrypted vault.");}catch(e){setNotice(e instanceof Error?e.message:"Account save failed.");}}
  async function saveAccountList(){try{await writeVault({accounts:accounts.map(a=>({index:a.index,label:a.label}))});setNotice("The account list was saved to the encrypted vault.");}catch(e){setNotice(e instanceof Error?e.message:"Could not save accounts.");}}
  async function revealPhrase(){setBusy(true);try{const record=await store.read();if(!record)throw new Error("Vault not found.");const payload=await decryptVault(record,revealPassword);setWalletPhrase(payload.recoveryPhrase);setPhraseVisible(true);setRevealPassword("");setNotice("Never share your recovery phrase.");}catch(e){setNotice(e instanceof Error?e.message:"Password verification failed.");}finally{setBusy(false);}}
  async function copyAddress(){if(active){await navigator.clipboard.writeText(active.address);setNotice("Address copied.");}}
  async function copyReceiveUri(){if(active){await navigator.clipboard.writeText(buildReceiveUri(active.address,receiveNetwork));setNotice("Network-specific receive URI copied.");}}
  function closeWallet(){setVaultPassword("");setWalletPhrase("");setTonMnemonic(undefined);setPhrase("");setAccounts([]);setTokens([]);setTransactions([]);setNetworks(defaults);setPhraseVisible(false);setProfileOpen(false);setMode("welcome");}
  async function addCustomNetwork(){
    try{const chainId=Number(networkForm.chainId),decimals=Number(networkForm.decimals);if(!Number.isSafeInteger(chainId)||chainId<=0||!networkForm.name.trim()||!/^https?:\/\//i.test(networkForm.rpc))throw new Error("Enter a valid chain ID, network name, and HTTP(S) RPC URL.");
      if(networks.some(n=>n.chainId===chainId))throw new Error("This chain ID is already added.");
      const n:EvmNetwork={chainId,name:networkForm.name.trim(),nativeCurrency:{name:networkForm.currencyName.trim()||networkForm.symbol,symbol:networkForm.symbol.trim().toUpperCase(),decimals},rpcUrls:[networkForm.rpc.trim()],blockExplorerUrls:networkForm.explorer.trim()?[networkForm.explorer.trim()]:[]};
      if(!n.nativeCurrency.symbol)throw new Error("Enter the native currency symbol.");const provider=new JsonRpcProvider(n.rpcUrls[0],chainId);const actual=await provider.getNetwork();if(Number(actual.chainId)!==chainId)throw new Error("The RPC endpoint chain ID does not match.");
      const next=[...networks,n];setNetworks(next);setSelectedChain(chainId);await writeVault({networks:next});setNetworkForm({chainId:"",name:"",symbol:"",currencyName:"",rpc:"",explorer:"",decimals:"18"});setNotice("The network was verified and added to the encrypted vault.");
    }catch(e){setNotice(e instanceof Error?e.message:"Network add failed.");}
  }
  async function removeNetwork(chainId:number){const next=networks.filter(n=>n.chainId!==chainId);setNetworks(next);setTokens(old=>old.filter(t=>t.chainId!==chainId));try{await writeVault({networks:next,tokens:tokens.filter(t=>t.chainId!==chainId)});setNotice("The network and its tracked tokens were removed.");}catch(e){setNotice(e instanceof Error?e.message:"Network remove failed.");}}
  async function addErc20(){setBusy(true);try{const n=networks.find(x=>x.chainId===selectedChain);if(!n)throw new Error("Select a network first.");const metadata=await inspectErc20Token(n,tokenAddress);
    if(tokens.some(t=>t.chainId===n.chainId&&t.address.toLowerCase()===metadata.address.toLowerCase()))throw new Error("This token is already added.");
    const next=[...tokens,{...metadata,address:getAddress(metadata.address),enabled:true}];setTokens(next);await writeVault({tokens:next});setTokenAddress("");setTab("assets");setNotice(metadata.symbol+" token was added to Assets.");
  }catch(e){setNotice(e instanceof Error?e.message:"Could not read token metadata.");}finally{setBusy(false);}}
  async function toggleToken(token:TrackedToken){const next=tokens.map(t=>t.chainId===token.chainId&&t.address.toLowerCase()===token.address.toLowerCase()?{...t,enabled:!t.enabled}:t);setTokens(next);try{await writeVault({tokens:next});setNotice(token.symbol+(token.enabled?" was hidden from Assets.":" will be shown in Assets."));}catch(e){setNotice(e instanceof Error?e.message:"Token setting save failed.");}}
  async function submitTransfer(){
    if(!active)return;
    if(!sendConfirmed){setNotice("Confirm that you have checked the network, recipient, and amount.");return;}
    setBusy(true);setTxHash("");
    let submittedHash="";
    try{
      const n=networks.find(x=>x.chainId===sendNetwork);if(!n)throw new Error("Select a network.");
      const token=sendToken==="native"?undefined:tokens.find(t=>t.chainId===sendNetwork&&t.address.toLowerCase()===sendToken.toLowerCase());
      if(sendToken!=="native"&&!token)throw new Error("Selected token is not available on this network.");
      submittedHash=await sendWalletAsset({phrase:walletPhrase,accountIndex:active.index,network:n,recipient,amount:sendAmount,token});
      setTxHash(submittedHash);
      const entry:WalletTransaction={id:submittedHash,hash:submittedHash,chainId:n.chainId,accountIndex:active.index,direction:"sent",assetSymbol:token?.symbol??n.nativeCurrency.symbol,amount:sendAmount,recipient:getAddress(recipient),createdAt:Date.now(),status:"pending"};
      const next=[entry,...transactions].slice(0,300);
      setTransactions(next);
      try{await writeVault({transactions:next});setNotice("Transaction submitted and saved to encrypted history.");}
      catch{setNotice("Transaction was submitted, but encrypted history could not be saved. Copy the transaction hash shown below.");}
      setRecipient("");setSendAmount("");setSendConfirmed(false);
    }catch(e){
      setNotice(submittedHash?"Transaction was submitted. Hash: "+submittedHash:(e instanceof Error?e.message:"Transaction failed."));
    }finally{setBusy(false);}
  }
  async function connectExternalWallet(){
    setBusy(true);
    try{
      const injected=(window as Window & { ethereum?: Eip1193Provider }).ethereum;
      if(!injected)throw new Error("No injected EVM wallet was detected. Open WalletFi inside MetaMask or another compatible wallet browser.");
      const accounts=await connectInjectedProvider(injected);
      if(!accounts.length)throw new Error("The wallet did not return an authorized account.");
      setExternalProvider(injected);setWcAccount(getAddress(accounts[0]));setWcStatus("Connected · Injected wallet");
      injected.on?.("accountsChanged",(items)=>{if(Array.isArray(items)&&typeof items[0]==="string"){setWcAccount(getAddress(items[0]));setWcStatus("Connected · Injected wallet");}else{setWcAccount("");setWcStatus("Disconnected");}});
      injected.on?.("disconnect",()=>{setWcAccount("");setWcStatus("Disconnected");setExternalProvider(null);});
      setNotice("External injected wallet connected. This does not authorize transactions.");
    }catch(e){setNotice(e instanceof Error?e.message:"Injected wallet connection failed.");}
    finally{setBusy(false);}
  }
  async function disconnectExternalWallet(){
    try{const p=externalProvider as (Eip1193Provider&{disconnect?:()=>Promise<void>})|null;await p?.disconnect?.();}
    finally{setExternalProvider(null);setWcAccount("");setWcStatus("Disconnected");}
  }
  async function refreshAssets(){if(!active)return;setLoadingBalances(true);setLoadingPrices(true);const out:Record<string,string>={};try{for(const n of networks){try{const p=new JsonRpcProvider(n.rpcUrls[0],n.chainId);out[n.chainId+":native"]=formatUnits(await p.getBalance(active.address),n.nativeCurrency.decimals);for(const t of tokens.filter(x=>x.chainId===n.chainId&&x.enabled)){try{const c=new Contract(t.address,erc20Abi,p);const raw=await c.balanceOf(active.address) as bigint;out[n.chainId+":"+t.address.toLowerCase()]=formatUnits(raw,t.decimals);}catch{out[n.chainId+":"+t.address.toLowerCase()]="Unavailable";}}}catch{out[n.chainId+":native"]="RPC unavailable";}}setBalances(out);}finally{setLoadingBalances(false);}try{setPrices(await fetchPortfolioPrices(networks,tokens.filter(t=>t.enabled)));}catch{setPrices({});}finally{setLoadingPrices(false);}}
  async function refreshHistory(){
    setRefreshingHistory(true);
    try{
      const pending=transactions.filter(t=>t.status==="pending");
      const updates=await Promise.all(pending.map(async tx=>{
        const network=networks.find(n=>n.chainId===tx.chainId);if(!network)return tx;
        try{const provider=new JsonRpcProvider(network.rpcUrls[0],network.chainId);const receipt=await provider.getTransactionReceipt(tx.hash);
          if(!receipt)return tx;
          return {...tx,status:receipt.status===1?"confirmed" as const:"failed" as const,blockNumber:receipt.blockNumber};
        }catch{return tx;}
      }));
      const byId=new Map(updates.map(t=>[t.id,t]));
      const statusUpdated=transactions.map(t=>byId.get(t.id)??t);
      const discovered:WalletTransaction[]=[];
      for(const network of networks){
        const networkTokens=tokens.filter(t=>t.enabled&&t.chainId===network.chainId);
        const provider=new JsonRpcProvider(network.rpcUrls[0],network.chainId);
        discovered.push(...await scanIncomingNativeTransfers({
          provider,network,address:active.address,accountIndex:active.index,
          existing:[...statusUpdated,...discovered]
        }));
        if(networkTokens.length){
          discovered.push(...await scanIncomingErc20Transfers({
            provider,network,tokens:networkTokens,address:active.address,
            accountIndex:active.index,existing:[...statusUpdated,...discovered]
          }));
        }
      }
      const next=[...discovered,...statusUpdated].slice(0,300);
      setTransactions(next);await writeVault({transactions:next});
      setNotice("Recent incoming ERC-20 transfers and pending send statuses were refreshed.");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not refresh transaction history.");}
    finally{setRefreshingHistory(false);}
  }

  return <main className="shell">
    <header className="topbar"><div className="brand"><span className="brand-icon"><Wallet size={21}/></span><b>WalletFi</b></div><span className="pill">EVM + TON Wallet · Development</span></header>
    {mode==="loading"&&<section className="panel narrow"><p className="muted">Local wallet vault loading…</p></section>}
    {mode==="welcome"&&<section className="hero"><div className="orb"><Wallet size={42}/></div><p className="eyebrow">YOUR KEYS. YOUR ASSETS.</p><h1>Welcome to <em>WalletFi</em></h1><p className="muted">Get started with a self-custody EVM wallet.</p><div className="choice-grid"><button className="choice" onClick={beginImport}><KeyRound/><strong>Import an existing wallet</strong><span>Import with a 12-word recovery phrase</span></button><button className="choice" onClick={beginCreate}><Plus/><strong>Create a new wallet</strong><span>Generate a new 12-word phrase</span></button></div>{hasVault&&<button className="secondary unlock-existing" onClick={()=>setMode("unlock")}><LockKeyhole size={16}/> Unlock wallet on this device</button>}<p className="fine"><ShieldCheck size={14}/> Your recovery phrase and private keys are never sent to a server.</p></section>}
    {mode==="import"&&<section className="panel narrow"><button className="back" onClick={()=>setMode("welcome")}>← Back</button><KeyRound/><h2>Import an existing wallet</h2><p className="muted">Enter your 12 recovery words in the correct order.</p><textarea value={phrase} onChange={e=>setPhrase(e.target.value)} placeholder="Enter 12 words separated by spaces" rows={4}/><button className="primary" onClick={continueImport}>Verify phrase</button></section>}
    {mode==="create"&&<section className="panel narrow"><button className="back" onClick={()=>setMode("welcome")}>← Back</button><ShieldCheck/><h2>Your recovery phrase</h2><p className="warning">Write these 12 words down and store them offline. Never share them.</p><div className="words">{words.map((w,i)=><div key={i}><small>{i+1}</small><b>{w}</b></div>)}</div><div className="actions"><button className="secondary" onClick={beginBackup}>I have backed up my phrase</button><button className="primary" onClick={()=>setMode("password")}>Skip</button></div></section>}
    {mode==="verify"&&challenge&&<section className="panel narrow"><button className="back" onClick={()=>setMode("create")}>← Back</button><h2>Verify recovery phrase</h2>{challenge.positions.map((p,i)=><label className="field" key={p}>Word #{p+1}<select value={answers[i]} onChange={e=>setAnswers(old=>old.map((v,j)=>j===i?e.target.value:v))}><option value="">Select a word</option>{words.map((w,j)=><option key={j} value={w}>{w}</option>)}</select></label>)}<button className="primary" onClick={verifyBackup}>Verify Backup</button></section>}
    {mode==="password"&&<section className="panel narrow"><button className="back" onClick={()=>setMode(purpose==="create"?"create":"import")}>← Back</button><LockKeyhole/><h2>Set wallet password</h2><label className="field">Password (6 digits)<input type={passwordVisible?"text":"password"} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="Enter 6 digits"/><button type="button" className="icon-button" aria-label={passwordVisible?"Hide password":"Show password"} onClick={()=>setPasswordVisible(v=>!v)}>{passwordVisible?<EyeOff size={16}/>:<Eye size={16}/>}</button></label><label className="field">Confirm password<input type={confirmPasswordVisible?"text":"password"} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="Re-enter 6 digits"/><button type="button" className="icon-button" aria-label={confirmPasswordVisible?"Hide password":"Show password"} onClick={()=>setConfirmPasswordVisible(v=>!v)}>{confirmPasswordVisible?<EyeOff size={16}/>:<Eye size={16}/>}</button></label><button className="primary" disabled={busy} onClick={saveNewVault}>{busy?"Saving…":"Create encrypted wallet"}</button></section>}
    {mode==="unlock"&&<section className="panel narrow"><button className="back" onClick={()=>setMode("welcome")}>← Back</button><LockKeyhole/><h2>Unlock saved wallet</h2><label className="field">Wallet password<input type={unlockPasswordVisible?"text":"password"} value={unlockPassword} onChange={e=>setUnlockPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={unlockPasswordVisible?"Hide password":"Show password"} onClick={()=>setUnlockPasswordVisible(v=>!v)}>{unlockPasswordVisible?<EyeOff size={16}/>:<Eye size={16}/>}</button></label><button className="primary" disabled={busy} onClick={unlockExisting}>Unlock Wallet</button></section>}
    {mode==="wallet"&&active&&<section className="panel">
      <div className="wallet-head"><div><p className="eyebrow">WALLET READY</p><h2>My Wallet</h2></div><button className="profile-button" onClick={()=>setProfileOpen(v=>!v)}><UserRound size={16}/> Profile <ChevronDown size={14}/></button></div>
      {profileOpen&&<div className="profile-menu"><button onClick={()=>{setPhraseVisible(false);setRevealPassword("");setNotice("Verify your vault password to reveal the phrase.");}}><Eye size={15}/> Reveal recovery phrase</button><label className="field">Re-enter password<input type={revealPasswordVisible?"text":"password"} value={revealPassword} onChange={e=>setRevealPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={revealPasswordVisible?"Hide password":"Show password"} onClick={()=>setRevealPasswordVisible(v=>!v)}>{revealPasswordVisible?<EyeOff size={16}/>:<Eye size={16}/>}</button></label><button className="secondary" disabled={busy||!revealPassword} onClick={revealPhrase}>Verify & Reveal phrase</button><button onClick={saveAccountList}>Encrypted account list save</button><button onClick={closeWallet}><LogOut size={15}/> Lock wallet</button></div>}
      {phraseVisible&&<div className="secret-box"><div className="row-between"><b>Recovery phrase</b><button className="icon-button" onClick={()=>setPhraseVisible(false)}><EyeOff size={16}/></button></div><div className="words">{walletPhrase.split(" ").map((w,i)=><div key={i}><small>{i+1}</small><b>{w}</b></div>)}</div></div>}
      <div className="account-toolbar"><label className="field">Active account<select value={activeIndex} onChange={e=>setActiveIndex(Number(e.target.value))}>{accounts.map((a,i)=><option key={a.id} value={i}>{a.label}</option>)}</select></label><button className="secondary" onClick={addAccount}><Plus size={15}/> Add account</button></div>
      <div className="address"><small>{active.label} · EVM address</small><code>{active.address}</code><button className="copy-button" onClick={copyAddress}><Copy size={14}/> Copy address</button></div>
      <nav className="wallet-tabs"><button className={tab==="assets"?"active":""} onClick={()=>setTab("assets")}><Coins size={15}/> Assets</button><button className={tab==="networks"?"active":""} onClick={()=>setTab("networks")}><Network size={15}/> Networks</button><button className={tab==="tokens"?"active":""} onClick={()=>setTab("tokens")}><Plus size={15}/> Add Token</button><button className={tab==="send"?"active":""} onClick={()=>setTab("send")}>Send</button><button className={tab==="receive"?"active":""} onClick={()=>setTab("receive")}>Receive</button><button className={tab==="history"?"active":""} onClick={()=>setTab("history")}>History</button><button className={tab==="connect"?"active":""} onClick={()=>setTab("connect")}>Connect</button><button className={tab==="dapps"?"active":""} onClick={()=>setTab("dapps")}>dApps</button><button className={tab==="ton"?"active":""} onClick={()=>setTab("ton")}>TON · Gram</button></nav>
      {tab==="send"&&<div className="tab-content"><h3>Send Assets</h3><p className="muted">The signing key is derived locally from this wallet's recovery phrase. Secrets are never sent to a server.</p>
        <label className="field">Network<select value={sendNetwork} onChange={e=>{setSendNetwork(Number(e.target.value));setSendToken("native");}}>{networks.map(n=><option key={n.chainId} value={n.chainId}>{n.name}</option>)}</select></label>
        <label className="field">Asset<select value={sendToken} onChange={e=>setSendToken(e.target.value)}><option value="native">{networks.find(n=>n.chainId===sendNetwork)?.nativeCurrency.symbol??"Native coin"}</option>{tokens.filter(t=>t.chainId===sendNetwork&&t.enabled).map(t=><option key={t.address} value={t.address}>{t.symbol} · {t.name}</option>)}</select></label>
        <label className="field">Recipient address<input value={recipient} onChange={e=>{setRecipient(e.target.value);setSendConfirmed(false);}} placeholder="0x..."/></label>
        <label className="field">Amount<input inputMode="decimal" value={sendAmount} onChange={e=>{setSendAmount(e.target.value);setSendConfirmed(false);}} placeholder="0.0"/></label>
        <label className="confirm-send"><input type="checkbox" checked={sendConfirmed} onChange={e=>setSendConfirmed(e.target.checked)}/> I have verified the network, recipient address, and amount.</label>
        <button className="primary" disabled={busy||!recipient||!sendAmount||!sendConfirmed} onClick={submitTransfer}>{busy?"Submitting…":"Review & Send"}</button>
        {txHash&&<div className="tx-result"><b>Transaction submitted</b><code>{txHash}</code>{networks.find(n=>n.chainId===sendNetwork)?.blockExplorerUrls?.[0]&&<a href={networks.find(n=>n.chainId===sendNetwork)!.blockExplorerUrls![0]+"/tx/"+txHash} target="_blank" rel="noreferrer">View transaction ↗</a>}</div>}
        <p className="warning">Before sending, verify the network, recipient and amount. Blockchain transactions are irreversible. Confirm gas funds are available.</p>
      </div>}
      {tab==="receive"&&<div className="tab-content"><h3>Receive Assets</h3><p className="muted">Select a network, scan the QR code, or copy the address. The QR code includes the network chain ID.</p><label className="field">Receiving network<select value={receiveNetwork} onChange={e=>setReceiveNetwork(Number(e.target.value))}>{networks.map(n=><option key={n.chainId} value={n.chainId}>{n.name} · Chain {n.chainId}</option>)}</select></label><div className="receive-card">{receiveQr?<img className="receive-qr" src={receiveQr} alt={"Wallet receive QR for "+(networks.find(n=>n.chainId===receiveNetwork)?.name??"selected network")}/>:<div className="receive-qr-placeholder">Generating QR…</div>}<b>{networks.find(n=>n.chainId===receiveNetwork)?.name??"Selected network"}</b><small>Chain ID: {receiveNetwork}</small><code>{active.address}</code><div className="receive-actions"><button className="secondary" onClick={copyAddress}><Copy size={14}/> Copy address</button><button className="primary" onClick={copyReceiveUri}>Copy payment URI</button></div></div><p className="warning">Send only assets on the selected network to this address. Funds sent on the wrong network may be lost. The QR code does not specify an amount.</p></div>}
      {tab==="history"&&<div className="tab-content"><div className="row-between"><h3>Transaction History</h3><button className="secondary" disabled={refreshingHistory} onClick={refreshHistory}><RefreshCw size={14}/>{refreshingHistory?"Checking…":"Refresh status"}</button></div>
        {transactions.filter(t=>t.accountIndex===active.index).length===0?<div className="history-empty"><b>No transactions yet</b><small>Transactions sent from this account will appear here.</small></div>:transactions.filter(t=>t.accountIndex===active.index).map(tx=>{const network=networks.find(n=>n.chainId===tx.chainId);return <div className="history-item" key={tx.id}><div className="history-top"><div><b>{tx.direction==="received"?"Received":"Sent"} {tx.assetSymbol}</b><small>{network?.name??("Chain "+tx.chainId)} · {new Date(tx.createdAt).toLocaleString()}</small></div><span className={"tx-status "+tx.status}>{tx.status}</span></div><strong className="history-amount">{tx.direction==="received"?"+":"−"}{tx.amount} {tx.assetSymbol}</strong><small className="history-recipient">{tx.direction==="received"?"From: ":"To: "}{tx.recipient}</small><code>{tx.hash}</code>{tx.blockNumber!==undefined&&<small>Block #{tx.blockNumber}</small>}{network?.blockExplorerUrls?.[0]&&<a href={network.blockExplorerUrls[0]+"/tx/"+tx.hash} target="_blank" rel="noreferrer">View on explorer ↗</a>}</div>;})}
        <p className="fine">History includes WalletFi sends and recent incoming ERC-20 Transfer logs (10,000 blocks) and native-coin transfers (1,000 blocks) per network. Older activity is not indexed.</p>
      </div>}
      <div style={{display:tab==="dapps"?"block":"none"}}><WalletProviderPanel phrase={walletPhrase} account={active} networks={networks}/></div>
      {tab==="ton"&&<Suspense fallback={<div className="tab-content"><p className="muted">Loading TON wallet module…</p></div>}><TonWalletPanel mnemonic={tonMnemonic??walletPhrase} sharedMnemonic={walletPhrase} onNotice={setNotice}/></Suspense>}
      {tab==="connect"&&<div className="tab-content"><h3>Connect an External Wallet</h3><p className="muted">Connect an injected EVM wallet such as MetaMask from its in-app browser or a compatible browser extension. No project ID is required.</p>
        <div className="network-row"><div><b>Connection status</b><small>{wcStatus}</small></div><span className={wcAccount?"toggle on":"toggle"}>{wcAccount?"Connected":"Not connected"}</span></div>
        {wcAccount&&<div className="address"><small>External wallet account</small><code>{wcAccount}</code></div>}
        {!externalProvider?<button className="primary" disabled={busy} onClick={connectExternalWallet}>Connect injected wallet</button>:<button className="secondary" onClick={disconnectExternalWallet}>Disconnect wallet</button>}
        <p className="fine">Connecting only shares the account address. Every transaction and signature still requires a separate wallet confirmation.</p>
        <p className="warning">QR and remote mobile-wallet pairing are unavailable until the app owner configures a valid WalletConnect/Reown project ID. End users are never asked to enter one.</p>
      </div>}
      {tab==="assets"&&<div className="tab-content"><div className="row-between"><div><h3>Assets</h3><small className="portfolio-total">{Object.keys(prices).length?Object.entries(balances).reduce((sum,[key,value])=>sum+usdValue(value,prices[key]),0).toLocaleString(undefined,{style:"currency",currency:"USD",maximumFractionDigits:2}):"USD estimates unavailable"}{loadingPrices?" · updating prices":""}</small></div><button className="secondary" disabled={loadingBalances} onClick={refreshAssets}><RefreshCw size={14}/> {loadingBalances?"Loading…":"Refresh balances & prices"}</button></div>{networks.map(n=><div className="asset-network" key={n.chainId}><h4>{n.name}</h4><div className="asset-row"><div><b>{n.nativeCurrency.symbol}</b><small>Native asset</small></div><div className="asset-values"><strong>{balances[n.chainId+":native"]??"—"}</strong><small>{prices[n.chainId+":native"]!==undefined&&balances[n.chainId+":native"]&&balances[n.chainId+":native"]!=="RPC unavailable"?usdValue(balances[n.chainId+":native"],prices[n.chainId+":native"]).toLocaleString(undefined,{style:"currency",currency:"USD",maximumFractionDigits:2}):"Price unavailable"}</small></div></div>{tokens.filter(t=>t.chainId===n.chainId&&t.enabled).map(t=><div className="asset-row" key={t.address}><div><b>{t.symbol}</b><small>{t.name}</small></div><div className="asset-values"><strong>{balances[n.chainId+":"+t.address.toLowerCase()]??"—"}</strong><small>{prices[n.chainId+":"+t.address.toLowerCase()]!==undefined&&balances[n.chainId+":"+t.address.toLowerCase()]&&balances[n.chainId+":"+t.address.toLowerCase()]!=="Unavailable"?usdValue(balances[n.chainId+":"+t.address.toLowerCase()],prices[n.chainId+":"+t.address.toLowerCase()]).toLocaleString(undefined,{style:"currency",currency:"USD",maximumFractionDigits:2}):"Price unavailable"}</small></div></div>)}</div>)}<p className="fine">Balances come from your configured RPC. USD estimates use CoinGecko public prices; unsupported assets, missing market data or API limits show “Price unavailable”.</p></div>}
      {tab==="networks"&&<div className="tab-content"><h3>Supported EVM Networks</h3><p className="muted">Manage built-in networks and add custom EVM chains. Custom RPC chain IDs are verified.</p>{networks.map(n=><div className="network-row" key={n.chainId}><div><b>{n.name}</b><small>Chain ID: {n.chainId} · {n.nativeCurrency.symbol}</small></div><button className="icon-button" title="Remove network" onClick={()=>removeNetwork(n.chainId)}><Trash2 size={15}/></button></div>)}<h3>Add Custom Network</h3><div className="form-grid"><label className="field">Chain ID<input value={networkForm.chainId} onChange={e=>setNetworkForm({...networkForm,chainId:e.target.value})} placeholder="e.g. 11155111"/></label><label className="field">Network name<input value={networkForm.name} onChange={e=>setNetworkForm({...networkForm,name:e.target.value})} placeholder="Sepolia"/></label><label className="field">Native symbol<input value={networkForm.symbol} onChange={e=>setNetworkForm({...networkForm,symbol:e.target.value})} placeholder="ETH"/></label><label className="field">Currency name<input value={networkForm.currencyName} onChange={e=>setNetworkForm({...networkForm,currencyName:e.target.value})} placeholder="Ether"/></label><label className="field full">RPC URL<input value={networkForm.rpc} onChange={e=>setNetworkForm({...networkForm,rpc:e.target.value})} placeholder="https://..."/></label><label className="field full">Block explorer URL (optional)<input value={networkForm.explorer} onChange={e=>setNetworkForm({...networkForm,explorer:e.target.value})} placeholder="https://..."/></label><label className="field">Decimals<input value={networkForm.decimals} onChange={e=>setNetworkForm({...networkForm,decimals:e.target.value})}/></label></div><button className="primary" disabled={busy} onClick={addCustomNetwork}>Verify & Add Network</button></div>}
      {tab==="tokens"&&<div className="tab-content"><h3>Add ERC-20 Token</h3><p className="muted">Select a network and enter a contract address. The name, symbol, and decimals are read from the contract.</p><label className="field">Network<select value={selectedChain} onChange={e=>setSelectedChain(Number(e.target.value))}>{networks.map(n=><option key={n.chainId} value={n.chainId}>{n.name} ({n.chainId})</option>)}</select></label><label className="field">Token contract address<input value={tokenAddress} onChange={e=>setTokenAddress(e.target.value)} placeholder="0x..."/></label><button className="primary" disabled={busy||!isAddress(tokenAddress)} onClick={addErc20}>{busy?"Reading contract…":"Inspect & Add Token"}</button><h3>Tracked Tokens</h3>{tokens.map(t=><div className="network-row" key={t.chainId+":"+t.address}><div><b>{t.symbol} · {t.name}</b><small>{networks.find(n=>n.chainId===t.chainId)?.name??t.chainId} · {t.address.slice(0,8)}…{t.address.slice(-6)}</small></div><button className={t.enabled?"toggle on":"toggle"} onClick={()=>toggleToken(t)}>{t.enabled?"Enabled":"Disabled"}</button></div>)}</div>}
      <div className="feature-grid"><div><KeyRound/><b>Self-custody</b><small>Encrypted local vault</small></div><div><Wallet/><b>HD Accounts</b><small>{accounts.length} account(s)</small></div><div><ShieldCheck/><b>Recovery</b><small>12-word phrase</small></div></div>
      <p className="warning">Development build: history stores WalletFi sends and scans recent incoming ERC-20 logs (last 10,000 blocks per network) when enabled tokens are configured. Full historical indexing and swaps are not available. WalletConnect dApp provider mode is experimental and has not received an independent security audit; do not use real funds.</p>
    </section>}
    {notice&&<div className="notice" role="status">{notice}<button onClick={()=>setNotice("")}>×</button></div>}<footer>WalletFi · Self-custody first · Never share your recovery phrase</footer>
  </main>;
}
