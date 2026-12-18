const Button = ({
    children,
    type = "button",
    onClick,
    disabled = false,
    variant = "primary"
}) => {
    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled}
            className={`ui-button ui-button-${variant}`}
        >
            {children}
        </button>
    );
};

export default Button;