import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-src';

interface CaseData {
  id: string;
  name: string;
  encryptedValue: any;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  decryptedValue: number;
  isVerified: boolean;
  category: string;
  status: string;
  arbitratorCount: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [cases, setCases] = useState<CaseData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingCase, setCreatingCase] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newCaseData, setNewCaseData] = useState({ 
    name: "", 
    encryptedValue: "", 
    publicValue1: "",
    publicValue2: "",
    description: "",
    category: "web3",
    status: "pending"
  });
  const [selectedCase, setSelectedCase] = useState<CaseData | null>(null);
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState({
    total: 0,
    verified: 0,
    pending: 0,
    resolved: 0
  });
  const { initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevm = async () => {
      if (!isConnected || isInitialized) return;
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('FHEVM init error:', error);
      } finally {
        setFhevmInitializing(false);
      }
    };
    initFhevm();
  }, [isConnected, isInitialized, initialize]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const contract = await getContractReadOnly();
        if (contract) {
          setContractAddress(await contract.getAddress());
          const businessIds = await contract.getAllBusinessIds();
          const casesList: CaseData[] = [];
          
          for (const id of businessIds) {
            try {
              const data = await contract.getBusinessData(id);
              casesList.push({
                id,
                name: data.name,
                encryptedValue: null,
                publicValue1: Number(data.publicValue1),
                publicValue2: Number(data.publicValue2),
                description: data.description,
                creator: data.creator,
                timestamp: Number(data.timestamp),
                decryptedValue: Number(data.decryptedValue),
                isVerified: data.isVerified,
                category: "web3",
                status: data.isVerified ? "resolved" : "pending",
                arbitratorCount: 3
              });
            } catch (e) {
              console.error('Error loading case:', e);
            }
          }
          
          setCases(casesList);
          
          setStats({
            total: casesList.length,
            verified: casesList.filter(c => c.isVerified).length,
            pending: casesList.filter(c => !c.isVerified).length,
            resolved: casesList.filter(c => c.isVerified).length
          });
        }
      } catch (error) {
        console.error('Load error:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isConnected]);

  const handleIsAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (contract) {
        const result = await contract.isAvailable();
        if (result) {
          setTransactionStatus({ 
            visible: true, 
            status: "success", 
            message: "Contract is available" 
          });
        }
      }
    } catch (error) {
      console.error('isAvailable error:', error);
    } finally {
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const createCase = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingCase(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating case with FHE encryption..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const encryptedValue = parseInt(newCaseData.encryptedValue) || 0;
      const caseId = `case-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, encryptedValue);
      
      const tx = await contract.createBusinessData(
        caseId,
        newCaseData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newCaseData.publicValue1) || 0,
        parseInt(newCaseData.publicValue2) || 0,
        newCaseData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Confirming transaction..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Case created successfully" });
      
      const loadContract = await getContractReadOnly();
      if (loadContract) {
        const businessIds = await loadContract.getAllBusinessIds();
        const casesList: CaseData[] = [];
        
        for (const id of businessIds) {
          const data = await loadContract.getBusinessData(id);
          casesList.push({
            id,
            name: data.name,
            encryptedValue: null,
            publicValue1: Number(data.publicValue1),
            publicValue2: Number(data.publicValue2),
            description: data.description,
            creator: data.creator,
            timestamp: Number(data.timestamp),
            decryptedValue: Number(data.decryptedValue),
            isVerified: data.isVerified,
            category: "web3",
            status: data.isVerified ? "resolved" : "pending",
            arbitratorCount: 3
          });
        }
        
        setCases(casesList);
        setStats({
          total: casesList.length,
          verified: casesList.filter(c => c.isVerified).length,
          pending: casesList.filter(c => !c.isVerified).length,
          resolved: casesList.filter(c => c.isVerified).length
        });
      }
      
      setShowCreateModal(false);
      setNewCaseData({ 
        name: "", 
        encryptedValue: "", 
        publicValue1: "",
        publicValue2: "",
        description: "",
        category: "web3",
        status: "pending"
      });
    } catch (e: any) {
      const errorMsg = e.message?.includes("rejected") 
        ? "Transaction rejected" 
        : "Creation failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMsg });
    } finally { 
      setCreatingCase(false); 
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const handleDecrypt = async (caseId: string) => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      const contractWrite = await getContractWithSigner();
      if (!contractRead || !contractWrite) return;
      
      const caseData = await contractRead.getBusinessData(caseId);
      if (caseData.isVerified) {
        setDecryptedValue(Number(caseData.decryptedValue));
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified on-chain" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
        return;
      }
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(caseId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(caseId, abiEncodedClearValues, decryptionProof)
      );
      
      const value = result.decryptionResult.clearValues[encryptedValueHandle];
      setDecryptedValue(Number(value));
      
      setTransactionStatus({ 
        visible: true, 
        status: "success", 
        message: "Decryption verified successfully" 
      });
      
      const updatedContract = await getContractReadOnly();
      if (updatedContract) {
        const businessIds = await updatedContract.getAllBusinessIds();
        const casesList: CaseData[] = [];
        
        for (const id of businessIds) {
          const data = await updatedContract.getBusinessData(id);
          casesList.push({
            id,
            name: data.name,
            encryptedValue: null,
            publicValue1: Number(data.publicValue1),
            publicValue2: Number(data.publicValue2),
            description: data.description,
            creator: data.creator,
            timestamp: Number(data.timestamp),
            decryptedValue: Number(data.decryptedValue),
            isVerified: data.isVerified,
            category: "web3",
            status: data.isVerified ? "resolved" : "pending",
            arbitratorCount: 3
          });
        }
        
        setCases(casesList);
      }
    } catch (e: any) { 
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
    } finally { 
      setIsDecrypting(false); 
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const filteredCases = cases.filter(caseItem => {
    const matchesSearch = caseItem.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         caseItem.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = filterCategory === "all" || caseItem.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  if (loading) return (
    <div className="loading-screen">
      <div className="loading-spinner"></div>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo-section">
          <h1>Fhe Justice DAO</h1>
          <p>Confidential Peer-to-Peer Dispute Resolution</p>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={() => setShowStats(!showStats)}
            className="stats-btn"
          >
            {showStats ? "Hide Stats" : "Show Stats"}
          </button>
          <button 
            onClick={handleIsAvailable}
            className="check-btn"
          >
            Check Contract
          </button>
          <button 
            onClick={() => setShowCreateModal(true)}
            className={`create-btn ${!isConnected ? 'disabled' : ''}`}
            disabled={!isConnected}
          >
            + New Case
          </button>
          <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false} />
        </div>
      </header>

      {showStats && (
        <div className="stats-panel">
          <div className="stat-item">
            <div className="stat-value">{stats.total}</div>
            <div className="stat-label">Total Cases</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.verified}</div>
            <div className="stat-label">FHE Verified</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.pending}</div>
            <div className="stat-label">Pending</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.resolved}</div>
            <div className="stat-label">Resolved</div>
          </div>
        </div>
      )}

      <div className="main-content">
        <div className="sidebar">
          <div className="search-section">
            <input
              type="text"
              placeholder="Search cases..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
            <select 
              value={filterCategory} 
              onChange={(e) => setFilterCategory(e.target.value)}
              className="filter-select"
            >
              <option value="all">All Categories</option>
              <option value="web3">Web3/Legal</option>
              <option value="crypto">Crypto</option>
              <option value="contract">Smart Contract</option>
            </select>
          </div>

          <div className="folder-structure">
            <div className="folder-header">
              <h3>Case Files</h3>
              <button onClick={() => setIsRefreshing(true)} disabled={isRefreshing}>
                {isRefreshing ? "..." : "↻"}
              </button>
            </div>
            
            <div className="folder-list">
              {filteredCases.map((caseItem) => (
                <div 
                  key={caseItem.id} 
                  className={`folder-item ${selectedCase?.id === caseItem.id ? 'active' : ''} ${caseItem.isVerified ? 'verified' : ''}`}
                  onClick={() => setSelectedCase(caseItem)}
                >
                  <div className="folder-icon">📁</div>
                  <div className="folder-content">
                    <div className="folder-title">{caseItem.name}</div>
                    <div className="folder-meta">
                      <span className={`status-badge ${caseItem.status}`}>
                        {caseItem.status}
                      </span>
                      <span className="folder-date">
                        {new Date(caseItem.timestamp * 1000).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="content-area">
          {selectedCase ? (
            <div className="case-details">
              <div className="case-header">
                <h2>{selectedCase.name}</h2>
                <div className="case-status">
                  <span className={`status-tag ${selectedCase.status}`}>
                    {selectedCase.status.toUpperCase()}
                  </span>
                  {selectedCase.isVerified && (
                    <span className="verified-tag">FHE VERIFIED</span>
                  )}
                </div>
              </div>
              
              <div className="case-info">
                <div className="info-row">
                  <span className="info-label">Category:</span>
                  <span className="info-value">{selectedCase.category}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Created:</span>
                  <span className="info-value">
                    {new Date(selectedCase.timestamp * 1000).toLocaleString()}
                  </span>
                </div>
                <div className="info-row">
                  <span className="info-label">Creator:</span>
                  <span className="info-value">{selectedCase.creator.substring(0, 8)}...{selectedCase.creator.substring(36)}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Arbitrators:</span>
                  <span className="info-value">{selectedCase.arbitratorCount}</span>
                </div>
              </div>

              <div className="data-section">
                <h3>Case Evidence</h3>
                <div className="evidence-card">
                  <div className="evidence-header">
                    <h4>FHE Encrypted Evidence</h4>
                    {!isConnected ? (
                      <button className="decrypt-btn disabled" disabled>
                        Connect Wallet to Decrypt
                      </button>
                    ) : (
                      <button 
                        className={`decrypt-btn ${selectedCase.isVerified || decryptedValue !== null ? 'verified' : ''}`}
                        onClick={() => handleDecrypt(selectedCase.id)}
                        disabled={isDecrypting || fheIsDecrypting}
                      >
                        {isDecrypting || fheIsDecrypting ? "Decrypting..." :
                         selectedCase.isVerified ? "Already Verified" :
                         decryptedValue !== null ? "Re-verify" : "Decrypt Evidence"}
                      </button>
                    )}
                  </div>
                  
                  <div className="evidence-content">
                    <div className="data-point">
                      <span className="data-label">Encrypted Value:</span>
                      <span className="data-value">🔐 FHE Protected Integer</span>
                    </div>
                    
                    {selectedCase.isVerified && selectedCase.decryptedValue > 0 && (
                      <div className="data-point">
                        <span className="data-label">Decrypted Value:</span>
                        <span className="data-value verified-value">
                          {selectedCase.decryptedValue}
                        </span>
                      </div>
                    )}
                    
                    {decryptedValue !== null && !selectedCase.isVerified && (
                      <div className="data-point">
                        <span className="data-label">Decrypted Value:</span>
                        <span className="data-value local-value">
                          {decryptedValue} (Local)
                        </span>
                      </div>
                    )}
                    
                    <div className="data-point">
                      <span className="data-label">Public Value 1:</span>
                      <span className="data-value">{selectedCase.publicValue1}</span>
                    </div>
                    
                    <div className="data-point">
                      <span className="data-label">Public Value 2:</span>
                      <span className="data-value">{selectedCase.publicValue2}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="description-section">
                <h3>Description</h3>
                <p>{selectedCase.description}</p>
              </div>

              <div className="fhe-process">
                <h3>FHE Arbitration Process</h3>
                <div className="process-flow">
                  <div className="process-step">
                    <div className="step-number">1</div>
                    <div className="step-content">
                      <h4>Evidence Encryption</h4>
                      <p>Sensitive data encrypted with FHE</p>
                    </div>
                  </div>
                  <div className="process-step">
                    <div className="step-number">2</div>
                    <div className="step-content">
                      <h4>Arbitrator Review</h4>
                      <p>Review encrypted evidence without decryption</p>
                    </div>
                  </div>
                  <div className="process-step">
                    <div className="step-number">3</div>
                    <div className="step-content">
                      <h4>Opinion Aggregation</h4>
                      <p>Combine arbitrator decisions using FHE</p>
                    </div>
                  </div>
                  <div className="process-step">
                    <div className="step-number">4</div>
                    <div className="step-content">
                      <h4>Privacy-Preserving Resolution</h4>
                      <p>Execute settlement without revealing details</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-icon">⚖️</div>
              <h2>FHE Confidential Dispute Resolution</h2>
              <p>Select a case from the folder list to view details</p>
              <div className="feature-list">
                <div className="feature-item">
                  <div className="feature-icon">🔐</div>
                  <div className="feature-content">
                    <h4>Encrypted Case Storage</h4>
                    <p>All evidence stored with FHE encryption</p>
                  </div>
                </div>
                <div className="feature-item">
                  <div className="feature-icon">👥</div>
                  <div className="feature-content">
                    <h4>FHE Arbitrator Aggregation</h4>
                    <p>Multi-arbitrator decisions with privacy</p>
                  </div>
                </div>
                <div className="feature-item">
                  <div className="feature-icon">⚖️</div>
                  <div className="feature-content">
                    <h4>Private Judgment Execution</h4>
                    <p>Enforce resolutions without public exposure</p>
                  </div>
                </div>
                <div className="feature-item">
                  <div className="feature-icon">🔍</div>
                  <div className="feature-content">
                    <h4>Blind Evidence Verification</h4>
                    <p>Verify evidence without seeing contents</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Create New Case</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-btn">×</button>
            </div>
            
            <div className="modal-body">
              <div className="form-group">
                <label>Case Name</label>
                <input 
                  type="text" 
                  value={newCaseData.name}
                  onChange={(e) => setNewCaseData({...newCaseData, name: e.target.value})}
                  placeholder="Enter case name..."
                />
              </div>
              
              <div className="form-group">
                <label>Encrypted Evidence Value (Integer)</label>
                <input 
                  type="number" 
                  value={newCaseData.encryptedValue}
                  onChange={(e) => setNewCaseData({...newCaseData, encryptedValue: e.target.value})}
                  placeholder="Enter integer value for FHE encryption..."
                />
                <div className="input-note">Will be encrypted with FHE</div>
              </div>
              
              <div className="form-group">
                <label>Public Value 1</label>
                <input 
                  type="number" 
                  value={newCaseData.publicValue1}
                  onChange={(e) => setNewCaseData({...newCaseData, publicValue1: e.target.value})}
                  placeholder="Enter public value 1..."
                />
              </div>
              
              <div className="form-group">
                <label>Public Value 2</label>
                <input 
                  type="number" 
                  value={newCaseData.publicValue2}
                  onChange={(e) => setNewCaseData({...newCaseData, publicValue2: e.target.value})}
                  placeholder="Enter public value 2..."
                />
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <textarea 
                  value={newCaseData.description}
                  onChange={(e) => setNewCaseData({...newCaseData, description: e.target.value})}
                  placeholder="Enter case description..."
                  rows={4}
                />
              </div>
              
              <div className="fhe-notice">
                <div className="notice-icon">🔐</div>
                <div className="notice-content">
                  <strong>FHE Encryption Notice</strong>
                  <p>The evidence value will be encrypted using FHE and stored on-chain. Only authorized arbitrators can perform computations on the encrypted data.</p>
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button 
                onClick={() => setShowCreateModal(false)} 
                className="cancel-btn"
              >
                Cancel
              </button>
              <button 
                onClick={createCase} 
                disabled={creatingCase || isEncrypting || !newCaseData.name || !newCaseData.encryptedValue}
                className="submit-btn"
              >
                {creatingCase || isEncrypting ? "Creating..." : "Create Case"}
              </button>
            </div>
          </div>
        </div>
      )}

      {transactionStatus.visible && (
        <div className={`transaction-toast ${transactionStatus.status}`}>
          <div className="toast-content">
            {transactionStatus.status === "success" && "✓"}
            {transactionStatus.status === "error" && "✗"}
            {transactionStatus.status === "pending" && "⏳"}
            <span>{transactionStatus.message}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;