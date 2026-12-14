// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Deposito trattenuto per un singolo ordine: l'acquirente deposita,
///         il venditore incassa a conferma o scadenza, l'arbitro risolve le contestazioni.
contract OrderEscrow is ReentrancyGuard {
    enum State {
        AwaitingDeposit,
        Funded,
        Disputed,
        Released,
        Refunded
    }

    error NotBuyer();
    error NotArbiter();
    error WrongState(State current);
    error WrongAmount();
    error TooEarly();
    error NothingToWithdraw();
    error TransferFailed();
    error InvalidParties();

    event Deposited(address indexed buyer, uint256 amount);
    event Disputed(address indexed by);
    event Released(address indexed seller, uint256 amount);
    event Refunded(address indexed buyer, uint256 amount);
    event Withdrawn(address indexed to, uint256 amount);

    address public immutable buyer;
    address public immutable seller;
    address public immutable arbiter;
    uint256 public immutable price;
    uint256 public immutable releaseDelay; // es. 7 days
    uint256 public fundedAt;
    State public state;
    mapping(address => uint256) public credits;

    constructor(address _buyer, address _seller, address _arbiter, uint256 _price, uint256 _releaseDelay) {
        // parti valide e distinte, prezzo e scadenza non nulli
        if (
            _buyer == address(0) || _seller == address(0) || _arbiter == address(0) || _buyer == _seller
                || _arbiter == _buyer || _arbiter == _seller || _price == 0 || _releaseDelay == 0
        ) revert InvalidParties();
        buyer = _buyer;
        seller = _seller;
        arbiter = _arbiter;
        price = _price;
        releaseDelay = _releaseDelay;
    }

    function deposit() external payable {
        if (msg.sender != buyer) revert NotBuyer();
        if (state != State.AwaitingDeposit) revert WrongState(state);
        if (msg.value != price) revert WrongAmount();
        state = State.Funded;
        fundedAt = block.timestamp;
        emit Deposited(msg.sender, msg.value);
    }

    /// @notice L'acquirente conferma la ricezione: il venditore può prelevare.
    function confirm() external {
        if (msg.sender != buyer) revert NotBuyer();
        _release();
    }

    /// @notice Chiunque può sbloccare dopo la scadenza, se non ci sono contestazioni.
    function releaseAfterTimeout() external {
        if (block.timestamp < fundedAt + releaseDelay) revert TooEarly();
        _release();
    }

    function dispute() external {
        if (msg.sender != buyer) revert NotBuyer();
        if (state != State.Funded) revert WrongState(state);
        state = State.Disputed;
        emit Disputed(msg.sender);
    }

    /// @notice L'arbitro decide: true = al venditore, false = rimborso all'acquirente.
    function resolve(bool toSeller) external {
        if (msg.sender != arbiter) revert NotArbiter();
        if (state != State.Disputed) revert WrongState(state);
        if (toSeller) {
            state = State.Released;
            credits[seller] += price;
            emit Released(seller, price);
        } else {
            state = State.Refunded;
            credits[buyer] += price;
            emit Refunded(buyer, price);
        }
    }

    /// @notice Pull payment: ognuno preleva il proprio credito.
    function withdraw() external nonReentrant {
        uint256 amount = credits[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        credits[msg.sender] = 0; // effects prima di interactions
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    function _release() private {
        if (state != State.Funded) revert WrongState(state);
        state = State.Released;
        credits[seller] += price;
        emit Released(seller, price);
    }
}
