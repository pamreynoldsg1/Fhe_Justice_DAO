pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FheJusticeDAO is ZamaEthereumConfig {
    
    struct CaseData {
        string caseId;                    
        euint32 encryptedEvidence;        
        uint256 publicEvidence1;          
        uint256 publicEvidence2;          
        string caseDescription;            
        address arbitrator;               
        uint256 timestamp;             
        uint32 decryptedVerdict; 
        bool isResolved; 
    }
    
    mapping(string => CaseData) public caseData;
    string[] public caseIds;
    
    event CaseCreated(string indexed caseId, address indexed arbitrator);
    event VerdictDecrypted(string indexed caseId, uint32 decryptedVerdict);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createCase(
        string calldata caseId,
        string calldata caseDescription,
        externalEuint32 encryptedEvidence,
        bytes calldata inputProof,
        uint256 publicEvidence1,
        uint256 publicEvidence2
    ) external {
        require(bytes(caseData[caseId].caseId).length == 0, "Case already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedEvidence, inputProof)), "Invalid encrypted evidence");
        
        caseData[caseId] = CaseData({
            caseId: caseId,
            encryptedEvidence: FHE.fromExternal(encryptedEvidence, inputProof),
            publicEvidence1: publicEvidence1,
            publicEvidence2: publicEvidence2,
            caseDescription: caseDescription,
            arbitrator: msg.sender,
            timestamp: block.timestamp,
            decryptedVerdict: 0,
            isResolved: false
        });
        
        FHE.allowThis(caseData[caseId].encryptedEvidence);
        FHE.makePubliclyDecryptable(caseData[caseId].encryptedEvidence);
        
        caseIds.push(caseId);
        emit CaseCreated(caseId, msg.sender);
    }
    
    function decryptVerdict(
        string calldata caseId, 
        bytes memory abiEncodedClearVerdict,
        bytes memory decryptionProof
    ) external {
        require(bytes(caseData[caseId].caseId).length > 0, "Case does not exist");
        require(!caseData[caseId].isResolved, "Case already resolved");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(caseData[caseId].encryptedEvidence);
        
        FHE.checkSignatures(cts, abiEncodedClearVerdict, decryptionProof);
        
        uint32 decodedVerdict = abi.decode(abiEncodedClearVerdict, (uint32));
        
        caseData[caseId].decryptedVerdict = decodedVerdict;
        caseData[caseId].isResolved = true;
        
        emit VerdictDecrypted(caseId, decodedVerdict);
    }
    
    function getEncryptedEvidence(string calldata caseId) external view returns (euint32) {
        require(bytes(caseData[caseId].caseId).length > 0, "Case does not exist");
        return caseData[caseId].encryptedEvidence;
    }
    
    function getCaseData(string calldata caseId) external view returns (
        string memory caseDescription,
        uint256 publicEvidence1,
        uint256 publicEvidence2,
        address arbitrator,
        uint256 timestamp,
        bool isResolved,
        uint32 decryptedVerdict
    ) {
        require(bytes(caseData[caseId].caseId).length > 0, "Case does not exist");
        CaseData storage data = caseData[caseId];
        
        return (
            data.caseDescription,
            data.publicEvidence1,
            data.publicEvidence2,
            data.arbitrator,
            data.timestamp,
            data.isResolved,
            data.decryptedVerdict
        );
    }
    
    function getAllCaseIds() external view returns (string[] memory) {
        return caseIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}