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
  // Set up as the wrong type (a company when they're not one, say): a fresh account.
  var restart = o.restart
    ? '<details class="pay-restart"><summary>Set up as the wrong type? <u>Start again</u></summary>' +
      window.DayliStripeType(o.restart + '-type', 'Start again as:') +
      '<p class="muted small">You’ll get a new Stripe account of this type, and Dayli will use it from now on. The old one won’t be used.</p>' +
      '<button type="button" class="btn" id="' + o.restart + '">Start again with Stripe</button></details>'
    : '';
  if (st.rejected) {
    return (
      '<span class="pl-pill warn">Stripe can’t take payments</span><' + h + '>Stripe has turned this account down</' + h + '>' +
      '<p class="muted">Stripe won’t take card payments on this account. Sign in to your Stripe dashboard and contact Stripe’s support to find out why.</p>' +
      '<div class="pay-acts">' + dash + '</div>'
    );
  }
  // An account made as a company that Stripe wants company papers for: often someone selling as themselves.
  var asCompany =
    st.business_type === 'company' &&
    needs.concat(problems).some(function (t) {
      return /compan|government records/i.test(t);
    });
  var wrong =
    asCompany && o.restart
      ? '<div class="pay-wrong"><b>Not a registered company?</b><p>Your Stripe account was set up as a company, so Stripe is asking for company documents. If you’re selling as yourself (an individual or sole trader), start again as yourself: Stripe will just need your own details and maybe a photo ID.</p>' +
        '<button type="button" class="btn primary" id="' + o.restart + '-me">Start again as myself</button></div>'
      : '';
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
      wrong +
      '<p class="muted small">Stripe checks these by law, so it can pay you. Dayli never sees them.</p>' +
      '<div class="pay-acts"><button type="button" class="btn primary hq-big" id="' + o.go + '">' + (wrong ? 'I am a company: fix this with Stripe' : 'Fix this with Stripe') + '</button>' + dash + check + '</div>' +
      restart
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
    '<div class="pay-acts"><button type="button" class="btn primary hq-big" id="' + o.go + '">Continue with Stripe</button>' + check + '</div>' +
    restart
  );
};

/* Who takes the money, asked before Stripe's pages so Stripe asks for the
 * right things: themselves (most organisers), a registered company or a
 * registered charity. DayliStripeType.value(root) is the one ticked. */
window.DayliStripeType = function (name, intro) {
  'use strict';
  var opts = [
    ['individual', 'Myself', 'An individual or sole trader. Most organisers, and anyone not registered as a company.'],
    ['company', 'A registered company', 'Listed at Companies House: Ltd, LLP or plc.'],
    ['non_profit', 'A registered charity', 'With a charity number.'],
  ];
  return (
    '<fieldset class="pay-type"><legend>' +
    (intro || 'Who’s taking the money?') +
    '</legend>' +
    opts
      .map(function (o, i) {
        return '<label><input type="radio" name="' + name + '" value="' + o[0] + '"' + (i === 0 ? ' checked' : '') + ' /><span><b>' + o[1] + '</b><small>' + o[2] + '</small></span></label>';
      })
      .join('') +
    '</fieldset>'
  );
};
window.DayliStripeType.value = function (root, name) {
  var x = root.querySelector('input[name="' + name + '"]:checked');
  return x ? x.value : 'individual';
};
