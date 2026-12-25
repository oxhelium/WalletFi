import { useEffect, useMemo, useRef, useState } from "react";
import { Core } from "@walletconnect/core";
import { WalletKit } from "@reown/walletkit";
import { HDNodeWallet, JsonRpcProvider, getAddress, getBytes, isAddress, toUtf8String } from "ethers";
import QrScanner from "qr-scanner";
import type { EvmNetwork, WalletAccount } from "../types";
import { reviewDappTransaction, type DappTransactionReview } from "./dapp-transaction-review";
import { getApprovedSwitchChain } from "./dapp-chain-switch";
import { decodeErc20Call, type DecodedErc20Call } from "./dapp-calldata";
import { buildAccountChangedEvents } from "./dapp-account-events";
import { removeSessionAccount } from "./dapp-session-permissions";

type Props = {
  phrase: string;
  account: WalletAccount;
  accounts: WalletAccount[];
  networks: EvmNetwork[];
};

type PendingProposal = any;
type PendingRequest = any;

const SUPPORTED_METHODS = [
  "eth_sendTransaction",
  "wallet_switchEthereumChain",
  "personal_sign",
  "eth_signTypedData_v4",
  "eth_chainId",
  "eth_accounts",
  "eth_requestAccounts",
  "eth_blockNumber",
  "eth_call",
  "eth_estimateGas",
  "eth_getBalance",
  "eth_getCode",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_getTransactionCount",
  "eth_getLogs",
  "eth_getBlockByNumber",
  "eth_getBlockByHash",
  "eth_getStorageAt",
  "eth_gasPrice",
  "eth_maxPriorityFeePerGas",
  "eth_feeHistory"
] as const;

const READ_METHODS = new Set([
  "eth_chainId", "eth_blockNumber", "eth_call", "eth_estimateGas",
  "eth_getBalance", "eth_getCode", "eth_getTransactionByHash",
  "eth_getTransactionReceipt", "eth_getTransactionCount", "eth_getLogs", "eth_getBlockByNumber", "eth_getBlockByHash", "eth_getStorageAt", "eth_gasPrice",
  "eth_maxPriorityFeePerGas", "eth_feeHistory"
]);

function rpcError(message: string) {
  return { code: 5000, message };
}

export default function WalletProviderPanel({ phrase, account, accounts, networks }: Props) {
  const [projectId, setProjectId] = useState(() => window.localStorage.getItem("walletfi.reown.projectId") ?? "");
  const [uri, setUri] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState("Not initialized");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [proposal, setProposal] = useState<PendingProposal | null>(null);
  const [request, setRequest] = useState<PendingRequest | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const walletRef = useRef<any>(null);
  const walletInitRef = useRef<Promise<any> | null>(null);
  const lastAccountAddressRef = useRef(account.address);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!scanOpen || !videoRef.current) return;
    const scanner = new QrScanner(
      videoRef.current,
      result => {
        setUri(result.data);
        setScanOpen(false);
        setNotice("QR code পড়া হয়েছে। Pair dApp চাপুন।");
      },
      { preferredCamera: "environment", highlightScanRegion: true, highlightCodeOutline: true }
    );
    scanner.start().catch(error => {
      setNotice(error instanceof Error ? error.message : "Camera access failed.");
    });
    return () => {
      scanner.stop();
      scanner.destroy();
    };
  }, [scanOpen]);

  const requestReview = useMemo((): { review: DappTransactionReview | null; error: string | null } => {
    if (request?.params?.request?.method !== "eth_sendTransaction") return { review: null, error: null };
    const chainId = Number(String(request.params?.chainId ?? "").split(":").pop());
    const network = networks.find(item => item.chainId === chainId);
    if (!network) return { review: null, error: "Requested chain is not configured in WalletFi." };
    try {
      return { review: reviewDappTransaction(request.params?.request?.params?.[0], network, account.address), error: null };
    } catch (error) {
      return { review: null, error: error instanceof Error ? error.message : "Transaction review failed." };
    }
  }, [request, networks, account.address]);

  const requestCalldataReview = useMemo((): DecodedErc20Call | null => {
    if (request?.params?.request?.method !== "eth_sendTransaction" || !requestReview.review || !requestReview.review.dataBytes) return null;
    return decodeErc20Call(requestReview.review.data);
  }, [request, requestReview]);

  const requestMessageReview = useMemo(() => {
    if (!request) return null;
    const method = request.params?.request?.method;
    const values = request.params?.request?.params ?? [];
    if (method === "personal_sign") {
      const signerValue = values.find((value: unknown) => typeof value === "string" && isAddress(value) && getAddress(value) === getAddress(account.address));
      const messageValue = values.find((value: unknown) => value !== signerValue);
      if (typeof messageValue !== "string") return { kind: "personal" as const, signer: String(signerValue ?? ""), message: "", error: "Requested signer does not match the active WalletFi account or message is missing.", blocked: true };
      try {
        const message = messageValue.startsWith("0x") ? toUtf8String(getBytes(messageValue)) : messageValue;
        return { kind: "personal" as const, signer: String(signerValue ?? ""), message, error: signerValue ? null : "Requested signer does not match the active WalletFi account.", blocked: !signerValue };
      } catch {
        return { kind: "personal" as const, signer: String(signerValue ?? ""), message: messageValue, error: "Message is not valid UTF-8; raw hex is shown.", blocked: !signerValue };
      }
    }
    if (method === "eth_signTypedData_v4") {
      try {
        const typed = typeof values[1] === "string" ? JSON.parse(values[1]) : values[1];
        const signer = String(values[0] ?? "");
        const validSigner = isAddress(signer) && getAddress(signer) === getAddress(account.address);
        return { kind: "typed" as const, signer, typed, error: validSigner ? null : "Typed-data signer does not match the active WalletFi account.", blocked: !validSigner };
      } catch {
        return { kind: "typed" as const, signer: String(values[0] ?? ""), typed: null, error: "Typed data JSON is invalid.", blocked: true };
      }
    }
    return null;
  }, [request, account.address]);

  const requestedDetails = useMemo(() => {
    if (!proposal) return null;
    const p = proposal.params ?? {};
    const ns = p.requiredNamespaces?.eip155 ?? {};
    const optional = p.optionalNamespaces?.eip155 ?? {};
    return {
      name: p.proposer?.metadata?.name ?? "Unknown dApp",
      url: p.proposer?.metadata?.url ?? "",
      chains: [...new Set([...(ns.chains ?? []), ...(optional.chains ?? [])])],
      methods: [...new Set([...(ns.methods ?? []), ...(optional.methods ?? [])])]
    };
  }, [proposal]);

  function refreshSessions(wallet: any) {
    try {
      setSessions(Object.values(wallet.getActiveSessions?.() ?? {}));
    } catch {
      setSessions([]);
    }
  }

  async function initialize() {
    if (!projectId.trim()) throw new Error("Reown Project ID দিন।");
    if (!/^[a-f0-9]{32,}$/i.test(projectId.trim())) throw new Error("Project ID format সঠিক নয়।");
    if (walletRef.current) return walletRef.current;
    if (walletInitRef.current) return walletInitRef.current;

    walletInitRef.current = (async () => {
      const core = new Core({ projectId: projectId.trim() });
      const wallet = await WalletKit.init({
        core,
        metadata: {
          name: "WalletFi",
          description: "Self-custody EVM wallet",
          url: window.location.origin,
          icons: []
        }
      });

      wallet.on("session_proposal", (event: any) => {
        if (mounted.current) {
          setProposal(event);
          setNotice("নতুন dApp connection request এসেছে। যাচাই করে অনুমোদন করুন।");
        }
      });
      wallet.on("session_request", (event: any) => {
        if (mounted.current) {
          setRequest(event);
          setNotice("dApp একটি wallet request পাঠিয়েছে।");
        }
      });
      wallet.on("session_delete", () => {
        if (mounted.current) {
          setRequest(null);
          refreshSessions(wallet);
          setNotice("dApp session disconnected.");
        }
      });

      walletRef.current = wallet;
      refreshSessions(wallet);
      setStatus("Wallet provider ready · saved sessions restored");
      return wallet;
    })();
    try {
      return await walletInitRef.current;
    } catch (error) {
      walletInitRef.current = null;
      throw error;
    }
  }

  useEffect(() => {
    if (!/^[a-f0-9]{32,}$/i.test(projectId.trim())) return;
    initialize().catch(error => {
      if (mounted.current) setStatus("Restore failed: " + (error instanceof Error ? error.message : "WalletConnect initialization failed."));
    });
  }, []);

  useEffect(() => {
    const wallet = walletRef.current;
    if (!wallet) return;
    const previous = lastAccountAddressRef.current;
    if (previous.toLowerCase() === account.address.toLowerCase()) return;
    lastAccountAddressRef.current = account.address;
    const activeSessions = Object.values(wallet.getActiveSessions?.() ?? {}) as any[];
    void (async () => {
      let delivered = 0;
      for (const item of activeSessions) {
        const events = buildAccountChangedEvents([item], account.address);
        for (const event of events) {
          try {
            await wallet.emitSessionEvent({
              topic: event.topic,
              event: { name: "accountsChanged", data: event.accounts },
              chainId: event.caipChainId
            });
            delivered += 1;
          } catch {
            // Keep the session; requests remain strictly scoped to approved CAIP-10 accounts.
          }
        }
      }
      if (mounted.current) setNotice(delivered
        ? "dApp session-গুলোকে active account পরিবর্তনের event পাঠানো হয়েছে।"
        : "নতুন account এই session-গুলোতে অনুমোদিত নয়। dApp reconnect করে account অনুমোদন করুন।");
    })();
  }, [account.address, sessions]);

  async function pairDapp() {
    setBusy(true);
    setNotice("");
    try {
      if (!/^wc:[0-9a-f-]+@2/i.test(uri.trim())) throw new Error("সঠিক WalletConnect v2 URI দিন।");
      const wallet = await initialize();
      await wallet.pair({ uri: uri.trim() });
      setUri("");
      setNotice("Pairing request পাঠানো হয়েছে। dApp proposal এলে এখানে দেখাবে।");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "WalletConnect pairing failed.");
    } finally {
      setBusy(false);
    }
  }

  async function approveProposal() {
    if (!proposal || !walletRef.current) return;
    setBusy(true);
    try {
      const params = proposal.params ?? {};
      const required = params.requiredNamespaces?.eip155 ?? {};
      const optional = params.optionalNamespaces?.eip155 ?? {};
      const requestedChains = [...new Set([...(required.chains ?? []), ...(optional.chains ?? [])])] as string[];
      const configured = new Set(networks.map(n => "eip155:" + n.chainId));
      const requiredChains = (required.chains ?? []) as string[];
      const unsupportedRequired = requiredChains.filter((chain: string) => !configured.has(chain));
      if (unsupportedRequired.length) throw new Error("dApp এমন chain চেয়েছে যা WalletFi-তে configured নয়: " + unsupportedRequired.join(", "));
      const chains = (requestedChains.length ? requestedChains : [...configured]).filter(chain => configured.has(chain));
      if (!chains.length) throw new Error("কোনো supported EVM chain পাওয়া যায়নি।");
      const requestedRequiredMethods = (required.methods ?? []) as string[];
      const requestedRequiredEvents = (required.events ?? []) as string[];
      const unsupportedEvents = requestedRequiredEvents.filter((event: string) => !["accountsChanged", "chainChanged"].includes(event));
      if (unsupportedEvents.length) throw new Error("dApp-এর required event সমর্থিত নয়: " + unsupportedEvents.join(", "));
      const unsupportedMethods = requestedRequiredMethods.filter(method => !SUPPORTED_METHODS.includes(method as any));
      if (unsupportedMethods.length) throw new Error("dApp-এর required method সমর্থিত নয়: " + unsupportedMethods.join(", "));
      const requestedMethods = [...new Set([...(required.methods ?? []), ...(optional.methods ?? [])])] as string[];
      const methods = SUPPORTED_METHODS.filter(method => requestedMethods.includes(method));
      if (!methods.length) throw new Error("dApp কোনো সমর্থিত EVM method চায়নি।");

      const session = await walletRef.current.approveSession({
        id: proposal.id,
        namespaces: {
          eip155: {
            chains,
            accounts: chains.flatMap(chain => accounts.map(item => chain + ":" + getAddress(item.address))),
            methods,
            events: ["accountsChanged", "chainChanged"]
          }
        }
      });
      setProposal(null);
      refreshSessions(walletRef.current);
      setNotice("dApp session অনুমোদিত হয়েছে: " + (params.proposer?.metadata?.name ?? session.topic));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Session approval failed.");
    } finally {
      setBusy(false);
    }
  }

  async function rejectProposal() {
    if (!proposal || !walletRef.current) return;
    setBusy(true);
    try {
      await walletRef.current.rejectSession({ id: proposal.id, reason: rpcError("User rejected the connection.") });
      setProposal(null);
      setNotice("Connection request প্রত্যাখ্যান করা হয়েছে।");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not reject request.");
    } finally {
      setBusy(false);
    }
  }

  async function executeRequest() {
    if (!request || !walletRef.current) return;
    setBusy(true);
    const { topic, id, params } = request;
    const method = params?.request?.method as string;
    const values = params?.request?.params ?? [];
    const activeSession = walletRef.current.getActiveSessions?.()?.[topic];
    const requestChain = String(params?.chainId ?? "");
    const authorizedAccounts = (activeSession?.namespaces?.eip155?.accounts ?? []).map((item: string) => item.toLowerCase());
    const requestedAccount = (requestChain + ":" + account.address).toLowerCase();
    if (!authorizedAccounts.includes(requestedAccount)) {
      try {
        await walletRef.current.respondSessionRequest({
          topic,
          response: { id, jsonrpc: "2.0", error: rpcError("The approved account or chain is no longer active. Reconnect the dApp.") }
        });
      } catch {
        // The session may already be expired or disconnected.
      }
      setRequest(null);
      setNotice("এই session-এর অনুমোদিত account/chain এখন active নয়। সঠিক account নির্বাচন করে dApp-এ নতুন করে connect করুন।");
      setBusy(false);
      return;
    }
    const chainId = Number(requestChain.split(":").pop());
    const network = networks.find(n => n.chainId === chainId);
    try {
      let result: unknown;
      if (method === "eth_accounts" || method === "eth_requestAccounts") {
        result = [getAddress(account.address)];
      } else if (method === "eth_chainId") {
        result = "0x" + chainId.toString(16);
      } else if (method === "wallet_switchEthereumChain") {
        const requested = values[0]?.chainId;
        const session = walletRef.current.getActiveSessions?.()?.[topic];
        const approved = getApprovedSwitchChain(requested, networks, session?.namespaces?.eip155?.accounts ?? []);
        await walletRef.current.emitSessionEvent({
          topic,
          event: { name: "chainChanged", data: approved.chainId },
          chainId: approved.caipChainId
        });
        result = null;
      } else if (method === "personal_sign") {
        const signerValue = values.find((value: unknown) => typeof value === "string" && isAddress(value) && getAddress(value) === getAddress(account.address));
        if (!signerValue) throw new Error("Requested signer does not match the active WalletFi account.");
        const messageValue = values.find((value: unknown) => value !== signerValue);
        if (typeof messageValue !== "string") throw new Error("Signing message is missing.");
        const message = messageValue;
        const signer = HDNodeWallet.fromPhrase(phrase, undefined, "m/44'/60'/0'/0/" + account.index);
        result = await signer.signMessage(message.startsWith("0x") ? getBytes(message) : message);
      } else if (method === "eth_signTypedData_v4") {
        const address = getAddress(String(values[0] ?? ""));
        if (address !== getAddress(account.address)) throw new Error("Requested signer does not match the active WalletFi account.");
        const typed = typeof values[1] === "string" ? JSON.parse(values[1]) : values[1];
        const signer = HDNodeWallet.fromPhrase(phrase, undefined, "m/44'/60'/0'/0/" + account.index);
        const { domain, types, message } = typed;
        const cleanTypes = { ...types };
        delete cleanTypes.EIP712Domain;
        result = await signer.signTypedData(domain, cleanTypes, message);
      } else if (method === "eth_sendTransaction") {
        if (!network) throw new Error("Requested chain is not configured in WalletFi.");
        const tx = values[0] ?? {};
        reviewDappTransaction(tx, network, account.address);
        const provider = new JsonRpcProvider(network.rpcUrls[0], network.chainId);
        const signer = HDNodeWallet.fromPhrase(phrase, undefined, "m/44'/60'/0'/0/" + account.index).connect(provider);
        const transaction = { ...tx, chainId: network.chainId };
        delete transaction.from;
        const sent = await signer.sendTransaction(transaction);
        result = sent.hash;
      } else if (READ_METHODS.has(method)) {
        if (!network) throw new Error("Requested chain is not configured in WalletFi.");
        const provider = new JsonRpcProvider(network.rpcUrls[0], network.chainId);
        result = await provider.send(method, values);
      } else {
        throw new Error("WalletFi blocks this method: " + method);
      }

      await walletRef.current.respondSessionRequest({
        topic,
        response: { id, jsonrpc: "2.0", result }
      });
      setRequest(null);
      setNotice(method === "eth_sendTransaction" ? "Transaction broadcast হয়েছে। Hash: " + String(result) : "dApp request approved.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Request failed.";
      try {
        await walletRef.current.respondSessionRequest({
          topic,
          response: { id, jsonrpc: "2.0", error: rpcError(message) }
        });
      } catch {
        // The peer may already have expired or disconnected the request.
      }
      setRequest(null);
      setNotice("Request সম্পন্ন হয়নি: " + message);
    } finally {
      setBusy(false);
    }
  }

  async function rejectRequest() {
    if (!request || !walletRef.current) return;
    setBusy(true);
    try {
      await walletRef.current.respondSessionRequest({
        topic: request.topic,
        response: { id: request.id, jsonrpc: "2.0", error: rpcError("User rejected the request.") }
      });
      setRequest(null);
      setNotice("dApp request প্রত্যাখ্যান করা হয়েছে।");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not reject request.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeSessionAccount(session: any, caipAccount: string) {
    if (!walletRef.current) return;
    setBusy(true);
    try {
      const namespaces = removeSessionAccount(session.namespaces, caipAccount);
      await walletRef.current.updateSession({ topic: session.topic, namespaces });
      refreshSessions(walletRef.current);
      setNotice("নির্বাচিত account-এর dApp permission প্রত্যাহার করা হয়েছে। dApp update গ্রহণ না করা পর্যন্ত পরিবর্তনটি সম্পূর্ণ নাও হতে পারে।");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Account permission revoke failed.");
    } finally {
      setBusy(false);
    }
  }

  async function extendSession(topic: string) {
    if (!walletRef.current) return;
    setBusy(true);
    try {
      await walletRef.current.extendSession({ topic });
      refreshSessions(walletRef.current);
      setNotice("WalletConnect session expiry protocol অনুযায়ী বাড়ানো হয়েছে।");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Session extension failed.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnectSession(topic: string) {
    if (!walletRef.current) return;
    setBusy(true);
    try {
      await walletRef.current.disconnectSession({ topic, reason: rpcError("Disconnected by user.") });
      refreshSessions(walletRef.current);
      setNotice("dApp session disconnect করা হয়েছে।");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Disconnect failed.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="tab-content">
    <h3>WalletFi dApp Provider</h3>
    <p className="muted">এখানে WalletFi নিজেই WalletConnect wallet হিসেবে কাজ করবে। Reown Dashboard থেকে নিজের Project ID ব্যবহার করুন। প্রতিটি connection ও signing request-এ আপনার অনুমতি লাগবে।</p>
    <label className="field">Reown / WalletConnect Project ID<input value={projectId} onChange={e => { setProjectId(e.target.value); if (e.target.value.trim()) window.localStorage.setItem("walletfi.reown.projectId", e.target.value.trim()); else window.localStorage.removeItem("walletfi.reown.projectId"); }} placeholder="নিজের Project ID"/></label>
    <div className="network-row"><div><b>Provider status</b><small>{status}</small></div><span className={walletRef.current ? "toggle on" : "toggle"}>{walletRef.current ? "Ready" : "Off"}</span></div>
    <label className="field">WalletConnect URI<input value={uri} onChange={e => setUri(e.target.value)} placeholder="wc:..."/></label>
    <div className="actions"><button className="secondary" disabled={busy} onClick={() => setScanOpen(v => !v)}>{scanOpen ? "Close QR scanner" : "Scan dApp QR"}</button><button className="primary" disabled={busy || !projectId.trim() || !uri.trim()} onClick={pairDapp}>{busy ? "Connecting…" : "Pair dApp"}</button></div>
    {scanOpen && <div className="qr-scanner-panel"><video ref={videoRef} muted playsInline/><p className="fine">Camera দিয়ে dApp-এর WalletConnect QR code স্ক্যান করুন।</p></div>}

    {requestedDetails && <div className="approval-card">
      <h3>Connection approval</h3>
      <b>{requestedDetails.name}</b>
      {requestedDetails.url && <small>{requestedDetails.url}</small>}
      <small>Requested chains: {requestedDetails.chains.join(", ") || "Not specified"}</small>
      <small>Requested methods: {requestedDetails.methods.join(", ") || "Not specified"}</small>
      <p className="warning">Approve করলে এই dApp এই wallet-এর সব বর্তমান HD account address দেখতে পারবে; account পরিবর্তনে accountsChanged event পাবে। Transaction ও signature-এর জন্য আলাদা approval লাগবে। নতুন HD account পরে যোগ করলে সেটি স্বয়ংক্রিয়ভাবে পুরোনো session-এ অনুমোদিত হবে না।</p>
      <div className="actions"><button className="secondary" disabled={busy} onClick={rejectProposal}>Reject</button><button className="primary" disabled={busy} onClick={approveProposal}>Approve connection</button></div>
    </div>}

    {request && <div className="approval-card">
      <h3>Wallet request approval</h3>
      <b>{request.params?.request?.method ?? "Unknown method"}</b>
      <small>Chain: {request.params?.chainId ?? "Unknown"}</small>
      {request.params?.request?.method === "eth_sendTransaction" && <div className="tx-review">
        {requestReview.error && <p className="warning">{requestReview.error}</p>}
        {requestReview.review && <>
          <div><small>Network</small><b>{requestReview.review.networkName} · Chain {requestReview.review.chainId}</b></div>
          <div><small>From</small><code>{requestReview.review.from}</code></div>
          <div><small>To</small><code>{requestReview.review.to ?? "Contract creation (no recipient)"}</code></div>
          <div><small>Native value</small><b>{requestReview.review.valueNative} {networks.find(n => n.chainId === requestReview.review?.chainId)?.nativeCurrency.symbol}</b></div>
          <div><small>Gas limit</small><b>{requestReview.review.gasLimit ?? "RPC will estimate"}</b></div>
          <div><small>Max fee per gas</small><b>{requestReview.review.maxFeePerGas ? requestReview.review.maxFeePerGas + " wei" : requestReview.review.gasPrice ? requestReview.review.gasPrice + " wei (gas price)" : "RPC default"}</b></div>
          <div><small>Estimated maximum network fee</small><b>{requestReview.review.estimatedMaxFeeNative ?? "Not supplied; final fee depends on network estimation"} {networks.find(n => n.chainId === requestReview.review?.chainId)?.nativeCurrency.symbol}</b></div>
          <div><small>Contract data</small><b>{requestReview.review.dataBytes} bytes{requestReview.review.functionSelector ? " · selector " + requestReview.review.functionSelector : ""}</b></div>
          {requestReview.review.dataBytes > 0 && <>
            {requestCalldataReview && <div className="decoded-call">
              <b>{requestCalldataReview.label}</b>
              <small>{requestCalldataReview.description}</small>
              <small>Selector-based best-effort decode only; contract ABI/implementation independently verified নয়। একই selector অন্য অর্থেও ব্যবহার হতে পারে।</small>
              {requestCalldataReview.fields.map(field => <div key={field.name}><small>{field.name}</small><code>{field.value}</code></div>)}
              {requestCalldataReview.warning && <p className="warning">{requestCalldataReview.warning}</p>}
            </div>}
            {!requestCalldataReview && <p className="warning">অজানা বা সমর্থিত নয় এমন contract calldata। নিচের raw hex নিজে যাচাই না করে approve করবেন না।</p>}
            <pre className="request-json">{requestReview.review.data}</pre>
          </>}
          {requestReview.review.contractCreation && <p className="warning">এটি একটি contract creation transaction। Bytecode যাচাই না করে অনুমোদন করবেন না।</p>}
        </>}
      </div>}
      {requestMessageReview?.kind === "personal" && <div className="tx-review"><div><small>Signer</small><code>{requestMessageReview.signer}</code></div><div><small>Message to sign</small><pre className="request-json">{requestMessageReview.message}</pre></div>{requestMessageReview.error && <p className="warning">{requestMessageReview.error}</p>}</div>}
      {requestMessageReview?.kind === "typed" && <div className="tx-review"><div><small>Signer</small><code>{requestMessageReview.signer}</code></div><div><small>Typed data (EIP-712)</small><pre className="request-json">{JSON.stringify(requestMessageReview.typed, null, 2)}</pre></div>{requestMessageReview.error && <p className="warning">{requestMessageReview.error}</p>}</div>}
      {!requestMessageReview && <pre className="request-json">{JSON.stringify(request.params?.request?.params ?? [], null, 2)}</pre>}
      <p className="warning">Approve করার আগে network, sender, recipient, native value, calldata এবং সম্পূর্ণ signing message যাচাই করুন। অনুমোদিত transaction/signature ফিরিয়ে নেওয়া যায় না।</p>
      <div className="actions"><button className="secondary" disabled={busy} onClick={rejectRequest}>Reject request</button><button className="primary" disabled={busy || (request.params?.request?.method === "eth_sendTransaction" && !!requestReview.error) || !!requestMessageReview?.blocked} onClick={executeRequest}>Approve & execute</button></div>
    </div>}

    <h3>Active dApp sessions</h3>
    {!sessions.length ? <p className="muted">কোনো active dApp session নেই।</p> : sessions.map(session => {
      const expiry = Number(session.expiry ?? 0);
      const approvedAccounts = (session.namespaces?.eip155?.accounts ?? []) as string[];
      return <div className="approval-card" key={session.topic}>
        <b>{session.peer?.metadata?.name ?? "Connected dApp"}</b>
        <small>{session.peer?.metadata?.url ?? session.topic}</small>
        <small>Approved chains: {(session.namespaces?.eip155?.chains ?? []).join(", ") || "None"}</small>
        <small>Session expiry: {expiry ? new Date(expiry * 1000).toLocaleString() : "Not supplied by WalletConnect"}</small>
        <div className="tx-review"><b>Approved accounts ({approvedAccounts.length})</b>
          {!approvedAccounts.length && <small>No EVM accounts currently approved.</small>}
          {approvedAccounts.map((entry: string) => <div className="network-row" key={entry}>
            <code>{entry}</code>
            <button className="secondary" disabled={busy || approvedAccounts.filter((item: string) => item.split(":").slice(0,2).join(":") === entry.split(":").slice(0,2).join(":")).length <= 1} onClick={() => revokeSessionAccount(session, entry)}>Revoke</button>
          </div>)}
        </div>
        <div className="actions"><button className="secondary" disabled={busy} onClick={() => extendSession(session.topic)}>Extend session</button><button className="secondary" disabled={busy} onClick={() => disconnectSession(session.topic)}>Disconnect</button></div>
        <p className="fine">একটি chain-এ শেষ অনুমোদিত account সরাতে হলে পুরো session disconnect করুন। Account revoke করতে dApp-কে session update গ্রহণ করতে হবে; ব্যর্থ হলে পুরো session disconnect করুন।</p>
      </div>;
    })}
    {notice && <p className="notice-inline" role="status">{notice}</p>}
    <p className="fine">WalletConnect relay-এ encrypted protocol messages আদান-প্রদান হয়। Recovery phrase/private key WalletFi থেকে পাঠানো হয় না। dApp metadata যাচাই করুন; session অনুমোদিত account-এর সঙ্গে বাঁধা থাকে, account বদলালে reconnect করুন। এই integration এখনো independent security audit করা হয়নি।</p>
  </div>;
}
