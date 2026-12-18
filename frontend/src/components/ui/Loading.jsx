const Loading = ({ text = "Loading..." }) => {
    return (
        <div className="ui-loading">
            <div className="ui-spinner"></div>
            <span>{text}</span>
        </div>
    );
};

export default Loading;