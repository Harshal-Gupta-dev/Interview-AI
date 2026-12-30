import { createContext, useRef, useState } from "react";

// eslint-disable-next-line react-refresh/only-export-components
export const interviewContext = createContext(null);

export const InterviewProvider = ({ children }) => {
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [report, setReport] = useState(null);
    const [reports, setReports] = useState([]);
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 12,
        total: 0,
        totalPages: 1,
        hasMore: false,
    });
    const [reportsLoaded, setReportsLoaded] = useState(false);

    // Client-side cache of full reports by ID so revisiting a report is instant (0ms network wait)
    const reportCacheRef = useRef(new Map());

    return (
        <interviewContext.Provider
            value={{
                loading,
                setLoading,
                loadingMore,
                setLoadingMore,
                report,
                setReport,
                reports,
                setReports,
                pagination,
                setPagination,
                reportsLoaded,
                setReportsLoaded,
                reportCacheRef,
            }}
        >
            {children}
        </interviewContext.Provider>
    );
};
