// The restaurant's final printed dine-in menu (1209 version, Mao 2026-12-17). $28 Classic vs $43 Premium are two different menus.
const S = {classic28:[2146,980],premium43:[2168,2237],rules:[2146,660],broths:[2146,1203],sets:[2168,577],dimsum:[2167,2195],bbq:[2168,1709],mains:[2167,647],drinks:[2168,1126]};
const fig = (n, alt, cap) => { const [w,h]=S[n]; const H=Math.round(h*1080/w);
  return `<figure class="dinein-part"><a href="/assets/menus/dinein-${n}-2x.webp" target="_blank" rel="noopener"><img src="/assets/menus/dinein-${n}.webp" srcset="/assets/menus/dinein-${n}.webp 1080w, /assets/menus/dinein-${n}-2x.webp ${w}w" sizes="(max-width:1009px) calc(100vw - 40px), 980px" width="1080" height="${H}" loading="lazy" decoding="async" alt="${alt}"></a><figcaption>${cap} · <a href="/assets/menus/dinein-${n}-2x.webp" target="_blank" rel="noopener">Enlarge ↗</a></figcaption></figure>`; };
export const ayceMenu = `<section id="ayce-menu" class="container drinks-menu ayce-menu" aria-labelledby="ayce-heading">
  <div class="drinks-heading"><p class="eyebrow">Dine-in menu</p><h2 id="ayce-heading">$28 Classic or $43 Premium</h2><p class="lead">Two different all-you-can-eat menus, not a lunch discount. At $28 the proteins are seafood and meatballs; there is no sliced meat. $43 Premium adds sliced beef, lamb, pork, chicken and more. Upgrade from $28 to $43 any time.</p>
    <div class="actions"><a class="button" href="/assets/menus/easy-joy-dine-in-menu.pdf" target="_blank" rel="noopener" type="application/pdf">Open full dine-in menu (PDF) <span aria-hidden="true">↗</span></a></div>
    <p class="fine">This is the menu at the table. Tap any part to open it larger; pinch to zoom on your phone. $28 Classic is Monday to Friday, 12 PM to 5 PM, not on major holidays; $43 Premium is all day, every day. Pickup prices further down the page can differ.</p>
  </div>
  <h3 class="dinein-sub">All-you-can-eat hot pot</h3>
  ${fig('classic28','$28 per person Classic AYCE, Monday to Friday 12 PM to 5 PM: 50+ veggies and seafood, dim sum cart, soda, desserts; white rice on request; excludes major holidays.','$28 Classic AYCE · Mon–Fri 12–5 PM')}
  ${fig('premium43','$43 per person Premium AYCE, includes Classic, plus sliced lamb, beef shoulder, fatty beef, pork belly, chicken, tripe and more; wagyu and snowflake beef $6.99 extra.','$43 Premium AYCE · includes Classic, adds sliced meats')}
  ${fig('rules','Dining rules: 90 minutes from seating; AYCE dine-in only; $13.99 per pound for leftovers; Premium AYCE $43 per person, upgrade any time; 20% gratuity for parties of 6 or more.','Before you order: 90-minute dining, no leftovers, upgrade any time')}
  ${fig('broths','Ten hot pot broths including Chongqing Spicy, Pork Bone, Fish Maw Chicken, Tom Yum, Hainan Coconut Chicken, Clear Oil Spicy, Green Peppercorn, Sour Spicy Golden Soup, Mushroom and Rich Tomato.','Must-try broths')}
  ${fig('sets','Mix and match sets: 2-person $95.99, 4-person $199.99, with premium hot pot plus BBQ, dim sum, rice or noodles.','Mix & match sets for 2 or 4')}
  <h3 class="dinein-sub">Dim sum, BBQ, mains & drinks (à la carte)</h3>
  <div class="dinein-grid">
  ${fig('dimsum','Premium dim sum menu with prices: soup dumplings, buns, rice rolls, pastries and more.','Premium dim sum')}
  ${fig('bbq','BBQ skewer menu with prices: chicken, lamb, beef, pork belly, shrimp, squid and more.','BBQ skewers')}
  ${fig('mains','Homestyle mains: fried noodles and fried rice with prices.','Homestyle mains')}
  ${fig('drinks','Drinks menu: beer, soju, Choya fruit wine, sake and wine with prices.','Drinks')}
  </div>
</section>`;
