// Boites de dialogue. body : HTML ; actions : [{ text, main, run }]

const Dialog = {
    open({ title, body, actions = [], wide = false, lock = false, ready })
    {
        const box = document.createElement('dialog');
        box.className = wide ? 'wide' : '';
        box.innerHTML = `<form method="dialog"><h2>${App.esc(title)}</h2>
            <div class="body">${body}</div><div class="foot"></div></form>`;
        const foot = box.querySelector('.foot');
        const close = () => { box.close(); };
        box.querySelector('form').addEventListener('submit', e =>
        {
            e.preventDefault();
            foot.querySelector('.main')?.click();
        });
        for (const a of actions)
        {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = a.text;
            if (a.main) button.className = 'main';
            // renvoyer false garde la boite ouverte
            button.onclick = async () =>
            {
                if (await a.run?.(box) !== false) close();
            };
            foot.append(button);
        }
        if (lock) box.addEventListener('cancel', e => e.preventDefault());
        box.addEventListener('close', () => box.remove());
        document.body.append(box);
        ready?.(box);
        box.showModal();
        return box;
    },

    confirm(title, text, label, run)
    {
        this.open({ title, body: `<p>${App.esc(text)}</p>`, actions: [
            { text: 'Annuler' }, { text: label, main: true, run }] });
    }
};

App.on('toast', ({ text, level }) =>
{
    const zone = document.getElementById('toasts');
    const div = document.createElement('div');
    div.className = level;
    div.textContent = text;
    zone.append(div);
    while (zone.children.length > 3) zone.firstChild.remove();
    setTimeout(() => div.remove(), 5000);
});

App.on('loaded', () => document.getElementById('toasts').replaceChildren());
