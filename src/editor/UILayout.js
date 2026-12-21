// Shared layout rules for the game UI and its editor preview.
export const anchors = ['Top Left','Top Center','Top Right','Center Left','Center','Center Right','Bottom Left','Bottom Center','Bottom Right'];

export function uiLayout(element) {
    const anchor = element.anchor || 'Top Left';
    const horizontal = anchor.includes('Right') ? 'right' : anchor.includes('Center') && !anchor.includes('Left') ? 'center' : 'left';
    const vertical = anchor.startsWith('Bottom') ? 'bottom' : anchor.startsWith('Center') ? 'center' : 'top';
    const x = Number(element.x) || 0, y = Number(element.y) || 0;
    const style = {
        width: Math.max(1, Number(element.width) || 1) + 'px',
        height: Math.max(1, Number(element.height) || 1) + 'px',
        borderRadius: Math.max(0, Number(element.radius) || 0) + 'px',
        fontSize: Math.max(8, Number(element.fontSize) || 14) + 'px',
        color: element.textColor || '#ffffff',
        background: element.type === 'Label' && !element.backgroundEnabled ? 'transparent' : element.color || '#39445b',
        opacity: String(Math.max(0, Math.min(1, Number(element.opacity ?? 1)))),
        justifyContent: element.align === 'Left' ? 'flex-start' : element.align === 'Right' ? 'flex-end' : 'center',
        textAlign: (element.align || 'Center').toLowerCase()
    };
    if (horizontal === 'right') style.right = x + 'px';
    else if (horizontal === 'center') style.left = 'calc(50% + ' + x + 'px)';
    else style.left = x + 'px';
    if (vertical === 'bottom') style.bottom = y + 'px';
    else if (vertical === 'center') style.top = 'calc(50% + ' + y + 'px)';
    else style.top = y + 'px';
    const tx = horizontal === 'center' ? '-50%' : '0';
    const ty = vertical === 'center' ? '-50%' : '0';
    style.transform = 'translate(' + tx + ', ' + ty + ')';
    return { style, xSign: horizontal === 'right' ? -1 : 1, ySign: vertical === 'bottom' ? -1 : 1,
        resizeX: horizontal === 'right' ? -1 : horizontal === 'center' ? 0.5 : 0,
        resizeY: vertical === 'bottom' ? -1 : vertical === 'center' ? 0.5 : 0 };
}
