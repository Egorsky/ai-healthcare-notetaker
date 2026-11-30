"use client"

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@clerk/nextjs';
import DatePicker from 'react-datepicker';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { Show, PricingTable, UserButton } from '@clerk/nextjs';

function ConsultationForm() {
    const { getToken, isLoaded, isSignedIn } = useAuth();

    // Form state
    const [patientName, setPatientName] = useState('');
    const [visitDate, setVisitDate] = useState<Date | null>(new Date());
    const [notes, setNotes] = useState('');

    // Streaming state
    const [output, setOutput] = useState('');
    const [loading, setLoading] = useState(false);

    const [error, setError] = useState('');
    const activeRequest = useRef<AbortController | null>(null);

    // Cancel the current request if the form is unmounted.
    useEffect(() => {
        return () => {
            activeRequest.current?.abort();
            activeRequest.current = null;
        };
    }, []);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();

        // A ref prevents duplicate submissions even before React re-renders.
        if (activeRequest.current || !isLoaded) return;

        setError('');
        setOutput('');

        if (!isSignedIn) {
            setError('Please sign in before generating a summary.');
            return;
        }
        if (!visitDate) {
            setError('Please select a date of visit.');
            return;
        }

        const controller = new AbortController();
        activeRequest.current = controller;
        setLoading(true);
        let buffer = '';

        try {
            // Request a fresh token for each user-initiated generation.
            const jwt = await getToken({ skipCache: true });
            if (controller.signal.aborted) return;
            if (!jwt) {
                throw new Error('Authentication required. Please sign in again.');
            }

            await fetchEventSource('/api', {
                signal: controller.signal,
                method: 'POST',
                openWhenHidden: true,
                headers: {
                    'Content-Type': 'application/json',
                    'accept': 'text/event-stream',
                    Authorization: `Bearer ${jwt}`,
                },
                body: JSON.stringify({
                    patient_name: patientName,
                    date_of_visit: visitDate.toISOString().slice(0, 10),
                    notes,
                }),
                async onopen(response) {
                    // Validate status before trying to parse an SSE response.
                    if (!response.ok) {
                        if (response.status === 401 || response.status === 403) {
                            throw new Error(`Authentication rejected (HTTP ${response.status}). Please try again or sign in again.`);
                        }
                        throw new Error(`Generation request failed (HTTP ${response.status}).`);
                    }
                    const contentType = response.headers.get('content-type') || '';
                    if (!contentType.startsWith('text/event-stream')) {
                        throw new Error(`Unexpected response content type: ${contentType || 'missing'}.`);
                    }
                },
                onmessage(ev) {
                    if (!ev.data) return;
                
                    const data = JSON.parse(ev.data);
                    buffer += data.text;
                    setOutput(buffer);
                },
                onclose() {
                    if (!buffer.trim()) {
                        throw new Error('The server closed the stream without generating a summary.');
                    }
                },
                onerror(err) {
                    // Throwing is the library's supported way to stop retries.
                    throw err;
                },
            });
        } catch (err) {
            if (!controller.signal.aborted) {
                // Do not display a failed partial medical summary as complete.
                setOutput('');
                setError(err instanceof Error ? err.message : 'Generation failed. Please try again.');
            }
        } finally {
            if (activeRequest.current === controller) {
                activeRequest.current = null;
                setLoading(false);
            }
        }
    }

    return (
        <div className="container mx-auto px-4 py-12 max-w-3xl">
            <h1 className="text-4xl font-bold text-gray-900 dark:text-gray-100 mb-8">
                Consultation Notes
            </h1>

            <form onSubmit={handleSubmit} className="space-y-6 bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8">
                <div className="space-y-2">
                    <label htmlFor="patient" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Patient Name
                    </label>
                    <input
                        id="patient"
                        type="text"
                        required
                        value={patientName}
                        onChange={(e) => setPatientName(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                        placeholder="Enter patient's full name"
                    />
                </div>

                <div className="space-y-2">
                    <label htmlFor="date" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Date of Visit
                    </label>
                    <DatePicker
                        id="date"
                        selected={visitDate}
                        onChange={(d: Date | null) => setVisitDate(d)}
                        dateFormat="yyyy-MM-dd"
                        placeholderText="Select date"
                        required
                        className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                    />
                </div>

                <div className="space-y-2">
                    <label htmlFor="notes" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Consultation Notes
                    </label>
                    <textarea
                        id="notes"
                        required
                        rows={8}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                        placeholder="Enter detailed consultation notes..."
                    />
                </div>

                <button 
                    type="submit" 
                    disabled={loading || !isLoaded || !isSignedIn}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200"
                >
                    {loading ? 'Generating Summary...' : 'Generate Summary'}
                </button>
            </form>

            {error && (
                <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
                    {error}
                </p>
            )}

            {output && (
                <section className="mt-8 bg-gray-50 dark:bg-gray-800 rounded-xl shadow-lg p-8">
                    <div className="markdown-content prose prose-blue dark:prose-invert max-w-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
                            {output}
                        </ReactMarkdown>
                    </div>
                </section>
            )}
        </div>
    );
}

export default function Product() {
    return (
        <main className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
            {/* User Menu in Top Right */}
            <div className="absolute top-4 right-4">
                <UserButton showName={true} />
            </div>

            {/* Subscription Protection */}
            <Show
                when={{ plan: 'subscription_plan' }}
                fallback={
                    <div className="container mx-auto px-4 py-12">
                        <header className="text-center mb-12">
                            <h1 className="text-5xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent mb-4">
                                Healthcare Professional Plan
                            </h1>
                            <p className="text-gray-600 dark:text-gray-400 text-lg mb-8">
                                Streamline your patient consultations with AI-powered summaries
                            </p>
                        </header>
                        <div className="max-w-4xl mx-auto">
                            <PricingTable />
                        </div>
                    </div>
                }
            >
                <ConsultationForm />
            </Show>
        </main>
    );
}