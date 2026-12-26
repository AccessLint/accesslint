export const fixtures = {
  forms: `<form>${'<label>Email <input type="email"></label><select><option>Home</option></select>'.repeat(12)}<button>Save</button></form>`,
  components: `<iframe title="Details" srcdoc="<button></button>"></iframe>
    <script>
      for (let i = 0; i < 60; i++) {
        const card = document.querySelector('main').appendChild(document.createElement('article'));
        card.attachShadow({mode:'open'}).innerHTML = '<h2>Order</h2><button></button><a href="#">Details</a>';
      }
    </script>`,
  table: `<table><tr><th>Item</th><th>Units</th><th>Price</th><th>Status</th></tr>
    ${'<tr><td>Chair</td><td>2</td><td>$49</td><td style="color:#aaa">In stock</td></tr>'.repeat(600)}
    </table>`,
};

export const viewport = { width: 1280, height: 720 };
