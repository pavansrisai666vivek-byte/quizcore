const QuizCoreLogo = ({ size = 40, darkText = false, showSub = true }) => {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="QuizCore Logo"
        style={{ flexShrink: 0 }}
      >
        {/* Emerald rounded square base */}
        <rect x="2" y="2" width="44" height="44" rx="12" fill="#14532D" />
        {/* Terracotta corner accent */}
        <path d="M32 2H34C40.6274 2 46 7.37258 46 14V16L32 2Z" fill="#C2410C" />
        {/* Styled editorial Q ring */}
        <circle cx="22.5" cy="23.5" r="10.5" stroke="#FAF7F2" strokeWidth="4" />
        {/* Terracotta Q tail slash */}
        <path d="M27.5 28.5L35 36" stroke="#F59E0B" strokeWidth="4.2" strokeLinecap="round" />
        {/* Inner check dot */}
        <circle cx="22.5" cy="23.5" r="2.6" fill="#F59E0B" />
      </svg>

      <div>
        <div
          style={{
            fontFamily: "'Georgia', serif",
            fontWeight: 700,
            fontSize: size >= 40 ? '1.22rem' : '1.08rem',
            lineHeight: 1.1,
            color: darkText ? '#18181B' : '#FAF7F2',
            letterSpacing: '-0.02em'
          }}
        >
          QuizCore
        </div>
        {showSub && (
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: darkText ? '#57534E' : '#D6D3D1',
              marginTop: '0.12rem'
            }}
          >
            Assessment Portal
          </div>
        )}
      </div>
    </div>
  );
};

export default QuizCoreLogo;
