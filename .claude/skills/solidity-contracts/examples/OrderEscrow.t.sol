// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Test} from "forge-std/Test.sol";
import {OrderEscrow} from "../src/OrderEscrow.sol";

contract Attacker {
    OrderEscrow public target;
    uint256 public reentered;

    constructor(OrderEscrow t) {
        target = t;
    }

    function setTarget(OrderEscrow t) external {
        target = t;
    }

    function attack() external {
        target.withdraw();
    }

    receive() external payable {
        if (reentered == 0) reentered = 1;
        try target.withdraw() {} catch {}
    }
}

contract OrderEscrowTest is Test {
    address buyer = makeAddr("buyer");
    address seller = makeAddr("seller");
    address arbiter = makeAddr("arbiter");
    uint256 constant PRICE = 1 ether;
    OrderEscrow esc;

    function setUp() public {
        esc = new OrderEscrow(buyer, seller, arbiter, PRICE, 7 days);
        vm.deal(buyer, 10 ether);
    }

    function _fund() internal {
        vm.prank(buyer);
        esc.deposit{value: PRICE}();
    }

    function test_depositOnlyBuyerExactAmount() public {
        vm.deal(seller, 1 ether);
        vm.prank(seller);
        vm.expectRevert(OrderEscrow.NotBuyer.selector);
        esc.deposit{value: PRICE}();
        vm.prank(buyer);
        vm.expectRevert(OrderEscrow.WrongAmount.selector);
        esc.deposit{value: PRICE - 1}();
        _fund();
        assertEq(uint256(esc.state()), uint256(OrderEscrow.State.Funded));
    }

    function test_confirmThenSellerWithdraws() public {
        _fund();
        vm.prank(buyer);
        esc.confirm();
        vm.prank(seller);
        esc.withdraw();
        assertEq(seller.balance, PRICE);
        assertEq(address(esc).balance, 0);
    }

    function test_timeoutRelease() public {
        _fund();
        vm.expectRevert(OrderEscrow.TooEarly.selector);
        esc.releaseAfterTimeout();
        vm.warp(block.timestamp + 7 days);
        esc.releaseAfterTimeout();
        assertEq(esc.credits(seller), PRICE);
    }

    function test_disputeBlocksTimeoutAndArbiterRefunds() public {
        _fund();
        vm.prank(buyer);
        esc.dispute();
        vm.warp(block.timestamp + 30 days);
        vm.expectRevert(abi.encodeWithSelector(OrderEscrow.WrongState.selector, OrderEscrow.State.Disputed));
        esc.releaseAfterTimeout();
        vm.prank(seller);
        vm.expectRevert(OrderEscrow.NotArbiter.selector);
        esc.resolve(true);
        vm.prank(arbiter);
        esc.resolve(false);
        vm.prank(buyer);
        esc.withdraw();
        assertEq(buyer.balance, 10 ether);
    }

    function test_noDoubleRelease() public {
        _fund();
        vm.prank(buyer);
        esc.confirm();
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(OrderEscrow.WrongState.selector, OrderEscrow.State.Released));
        esc.confirm();
    }

    function test_reentrancyOnWithdrawFails() public {
        // l'attaccante è il venditore: al primo prelievo prova a rientrare in withdraw()
        Attacker a = new Attacker(OrderEscrow(payable(address(0))));
        OrderEscrow e2 = new OrderEscrow(buyer, address(a), arbiter, PRICE, 7 days);
        a.setTarget(e2);
        vm.prank(buyer);
        e2.deposit{value: PRICE}();
        vm.prank(buyer);
        e2.confirm();
        a.attack();
        assertEq(a.reentered(), 1, "il tentativo di rientro e' avvenuto");
        assertEq(address(e2).balance, 0);
        assertEq(address(a).balance, PRICE, "fondi prelevati una sola volta");
    }

    function test_constructorRejectsInvalidParties() public {
        vm.expectRevert(OrderEscrow.InvalidParties.selector);
        new OrderEscrow(address(0), seller, arbiter, PRICE, 7 days);
        vm.expectRevert(OrderEscrow.InvalidParties.selector);
        new OrderEscrow(buyer, buyer, arbiter, PRICE, 7 days);
        vm.expectRevert(OrderEscrow.InvalidParties.selector);
        new OrderEscrow(buyer, seller, seller, PRICE, 7 days);
        vm.expectRevert(OrderEscrow.InvalidParties.selector);
        new OrderEscrow(buyer, seller, arbiter, 0, 7 days);
    }

    function testFuzz_wrongAmountAlwaysReverts(uint256 amount) public {
        amount = bound(amount, 0, 5 ether);
        vm.assume(amount != PRICE);
        vm.deal(buyer, amount);
        vm.prank(buyer);
        vm.expectRevert(OrderEscrow.WrongAmount.selector);
        esc.deposit{value: amount}();
    }
}
