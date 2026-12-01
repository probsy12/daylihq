/* Dayli HQ: what Stripe still needs from someone's account, said plainly, with
 * the button to sort it. Used on Card payments (hq.js) and Tickets & payouts
 * (tickets.js). st comes from payout-setup or stripe-connect ({ action:
 * 'status' }): problems (Stripe's own words when it turned something down),
 * needs (what's still to give), checking (Stripe is checking what was sent),
 * rejected. Plain browser JavaScript, no build. */
window.DayliStripeNeeds = function (st, o) {
  'use strict';
  var esc = o.esc;
  var h = o.small ? 'h3' : 'h2';
  var problems = st.problems || [];
  var needs = st.needs || [];
  var dash = '<button type="button" class="linkish" id="' + o.dash + '">Or sign in to your Stripe dashboard</button>';
  var check = '<button type="button" class="linkish" id="' + o.check + '">Check again</button>';
  if (st.rejected) {
    return (
      '<span class="pl-pill warn">Stripe can’t take payments</span><' + h + '>Stripe has turned this account down</' + h + '>' +
      '<p class="muted">Stripe won’t take card payments on this account. Sign in to your Stripe dashboard and contact Stripe’s support to find out why.</p>' +
      '<div class="pay-acts">' + dash + '</div>'
    );
  }
  if (problems.length || needs.length) {
    return (
      '<span class="pl-pill warn">Almost there</span><' + h + '>Stripe needs something from you</' + h + '>' +
      (problems.length
        ? '<div class="pay-why"><b>Stripe says</b>' +
          problems
            .map(function (p) {
              return '<p>“' + esc(p) + '”</p>';
            })
            .join('') +
          '</div>'
        : '') +
      (needs.length
        ? '<div class="pay-needs"><b>What to send</b><ul>' +
          needs
            .map(function (n) {
              return '<li>' + esc(n) + '</li>';
            })
            .join('') +
          '</ul></div>'
        : '') +
      '<p class="muted small">Stripe checks these by law, so it can pay you. Dayli never sees them.</p>' +
      '<div class="pay-acts"><button type="button" class="btn primary hq-big" id="' + o.go + '">Fix this with Stripe</button>' + dash + check + '</div>'
    );
  }
  if (st.checking) {
    return (
      '<span class="pl-pill warn">Almost there</span><' + h + '>Stripe is checking your details</' + h + '>' +
      '<p class="muted">Nothing more to do for now. This usually takes a few minutes, sometimes a day or two; card payments switch on as soon as Stripe’s happy.</p>' +
      '<div class="pay-acts">' + check + '</div>'
    );
  }
  return (
    '<span class="pl-pill warn">Almost there</span><' + h + '>Stripe needs a few more details</' + h + '>' +
    '<p class="muted">Carry on with Stripe to finish setting up.</p>' +
    '<div class="pay-acts"><button type="button" class="btn primary hq-big" id="' + o.go + '">Continue with Stripe</button>' + check + '</div>'
  );
};
