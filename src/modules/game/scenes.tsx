/** Escenarios ilustrados de cada lugar, detrás del personaje que conversa. */
export function SceneBackdrop({ placeId }: { placeId: string }) {
  if (placeId === "supermercado") {
    const products = ["#c33a22", "#f5b62e", "#0f7a74", "#3a86d6", "#7b4bb7", "#e9805f"];
    return (
      <svg viewBox="0 0 400 260" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="260" fill="#f3ead8" />
        <rect y="200" width="400" height="60" fill="#d8c8a6" />
        {[0, 1, 2].map((shelf) => (
          <g key={shelf} transform={`translate(${20 + shelf * 130} 30)`}>
            <rect width="110" height="150" rx="6" fill="#ffffff" stroke="#dfd0b4" strokeWidth="3" />
            {[0, 1, 2].map((row) => (
              <g key={row}>
                <rect x="6" y={44 + row * 46} width="98" height="5" fill="#dfd0b4" />
                {[0, 1, 2, 3, 4].map((i) => (
                  <rect key={i} x={10 + i * 19} y={18 + row * 46} width="14" height="26" rx="3" fill={products[(i + row + shelf) % products.length]} />
                ))}
              </g>
            ))}
          </g>
        ))}
        <rect x="0" y="178" width="400" height="40" fill="#0f7a74" />
        <rect x="300" y="150" width="70" height="30" rx="4" fill="#15233f" />
        <rect x="308" y="156" width="40" height="14" rx="2" fill="#9ad1e6" />
        <text x="20" y="22" fontSize="16" fontWeight="700" fill="#0f7a74">SUPERMERCADO</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 400 260" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="260" fill="#f3e7d3" />
      <rect y="210" width="400" height="50" fill="#d8c8a6" />
      <rect x="140" y="50" width="120" height="160" rx="4" fill="#6b4129" />
      <rect x="152" y="62" width="96" height="70" rx="4" fill="#9ad1e6" />
      <circle cx="238" cy="150" r="5" fill="#f5b62e" />
      <rect x="290" y="90" width="40" height="60" rx="4" fill="#15233f" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x="298" y={98 + i * 12} width="24" height="6" rx="2" fill="#fbf4e6" />)}
      <rect x="40" y="160" width="50" height="50" rx="4" fill="#a0662f" />
      <circle cx="65" cy="140" r="30" fill="#4f8f3e" />
      <circle cx="56" cy="132" r="14" fill="#6fb257" />
      <rect x="150" y="214" width="100" height="16" rx="3" fill="#c33a22" />
      <text x="20" y="30" fontSize="16" fontWeight="700" fill="#7b4bb7">MI EDIFICIO · 3B</text>
    </svg>
  );
}
