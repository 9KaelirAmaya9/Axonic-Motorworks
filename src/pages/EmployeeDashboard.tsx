import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Loader2, FileText, Download, LogOut, User, ChevronDown, FileCheck, FileSpreadsheet } from "lucide-react";
import { DocumentGenerator } from "@/lib/documentGenerator";

interface WorkOrder {
    id: string;
    invoice_number: string;
    service_type: string;
    description?: string;
    estimated_cost?: number;
    final_cost?: number;
    created_at: string;
    customer_name?: string;
    customer_email?: string;
    customer_phone?: string;
    customer_address?: string;
    vehicle_make?: string;
    vehicle_model?: string;
    vehicle_year?: string;
    vehicle_vin?: string;
    labor_rate?: number;
    labor_hours?: number;
    parts_total?: number;
    clients?: {
        contact_name: string;
        email: string;
        phone?: string;
        address?: string;
    };
}

const EmployeeDashboard = () => {
    const [loading, setLoading] = useState(true);
    const [userEmail, setUserEmail] = useState<string | null>(null);
    const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
    const navigate = useNavigate();
    const { toast } = useToast();

    useEffect(() => {
        const checkUser = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                navigate("/auth");
                return;
            }
            setUserEmail(session.user.email || null);
            fetchMyAgreements(session.user.email || "");
        };

        checkUser();
    }, [navigate]);

    const fetchMyAgreements = async (email: string) => {
        if (!email) {
            setLoading(false);
            return;
        }

        try {
            // Fetch orders where customer_email matches OR linked client email matches
            // Note: This is a simplified query. For strict security, we might want RLS policies.
            // Assuming for now that email matching is sufficient for this 'employee' view.

            const { data, error } = await supabase
                .from("orders")
                .select(`
          *,
          clients:client_id (
            contact_name,
            email,
            phone,
            address
          )
        `)
                .or(`customer_email.eq.${email},clients.email.eq.${email}`)
                .order("created_at", { ascending: false });

            if (error) throw error;
            setWorkOrders(data || []);
        } catch (error) {
            console.error("Error fetching agreements:", error);
            toast({
                title: "Error",
                description: "Failed to load your agreements.",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleGenerateDocument = async (order: WorkOrder, type: "vehicle-investment" | "client-services" | "contractor-agreement") => {
        try {
            toast({
                title: "Generating Document...",
                description: "Please wait while we generate your PDF.",
            });

            let docData: Record<string, unknown>;

            if (type === "vehicle-investment") {
                docData = {
                    agreement_number: `VIA-${order.invoice_number}`,
                    created_at: new Date().toISOString(),
                    client_name: order.customer_name || order.clients?.contact_name || "Investor",
                    client_email: order.customer_email || order.clients?.email,
                    vehicle_info: `${order.vehicle_year || ""} ${order.vehicle_make || ""} ${order.vehicle_model || ""}`.trim(),
                    investment_amount: order.estimated_cost || 0,
                    projected_return: undefined
                };
            } else if (type === "client-services") {
                docData = {
                    agreement_number: `CSA-${order.invoice_number}`,
                    created_at: new Date().toISOString(),
                    client_name: order.customer_name || order.clients?.contact_name || "Client",
                    client_phone: order.customer_phone || order.clients?.phone,
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    client_address: (order.clients as any)?.address,
                    client_email: order.customer_email || order.clients?.email,
                    vehicle_info: `${order.vehicle_year || ""} ${order.vehicle_make || ""} ${order.vehicle_model || ""}`.trim(),
                    vin: order.vehicle_vin,
                    services_description: order.description || order.service_type || "Services",
                    total_estimated_cost: order.estimated_cost || 0
                };
            } else {
                // contractor-agreement
                docData = {
                    agreement_number: `CA-${order.invoice_number}`,
                    created_at: new Date().toISOString(),
                    contractor_name: order.customer_name || order.clients?.contact_name || "Contractor",
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    contractor_address: (order.clients as any)?.address,
                    contractor_phone: order.customer_phone || order.clients?.phone,
                    contractor_email: order.customer_email || order.clients?.email,
                    role: order.service_type || "Technician",
                    rate: order.labor_rate ? `$${order.labor_rate}/hr` : "$0.00",
                    start_date: new Date(order.created_at).toLocaleDateString()
                };
            }

            // Generate PDF using DocumentGenerator
            const pdfBlob = await DocumentGenerator.generateDocument(type, { data: docData });

            // Create download link
            const url = URL.createObjectURL(pdfBlob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `${type}-${order.invoice_number}.pdf`;
            document.body.appendChild(link);
            link.click();

            // Cleanup
            setTimeout(() => {
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            }, 100);

            toast({
                title: "Success",
                description: "Document downloaded successfully.",
            });

        } catch (error) {
            console.error("Error generating PDF:", error);
            toast({
                title: "Error",
                description: "Failed to generate PDF.",
                variant: "destructive",
            });
        }
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
        navigate("/auth");
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="min-h-screen flex flex-col bg-background">
            <Navigation />

            <main className="flex-grow container mx-auto px-4 py-8 mt-16">
                <div className="flex justify-between items-center mb-8">
                    <div>
                        <h1 className="text-3xl font-bold text-foreground">Employee Dashboard</h1>
                        <p className="text-muted-foreground mt-1">Welcome, {userEmail}</p>
                    </div>
                    <Button variant="outline" onClick={handleLogout}>
                        <LogOut className="mr-2 h-4 w-4" />
                        Logout
                    </Button>
                </div>

                <div className="grid gap-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <FileText className="h-5 w-5" />
                                My Agreements
                            </CardTitle>
                            <CardDescription>
                                View and download your service agreements
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {workOrders.length === 0 ? (
                                <div className="text-center py-12 text-muted-foreground">
                                    <User className="h-12 w-12 mx-auto mb-4 opacity-20" />
                                    <p>No agreements found linked to your email address.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {workOrders.map((order) => (
                                        <div
                                            key={order.id}
                                            className="flex flex-col md:flex-row justify-between items-start md:items-center p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                                        >
                                            <div className="mb-4 md:mb-0">
                                                <h3 className="font-semibold">Agreement #{order.invoice_number}</h3>
                                                <p className="text-sm text-muted-foreground">
                                                    {order.service_type} • {new Date(order.created_at).toLocaleDateString()}
                                                </p>
                                                {(order.vehicle_make || order.vehicle_model) && (
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        Vehicle: {order.vehicle_year} {order.vehicle_make} {order.vehicle_model}
                                                    </p>
                                                )}
                                            </div>

                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="outline" size="sm" className="gap-2">
                                                        <Download className="h-4 w-4" />
                                                        Download
                                                        <ChevronDown className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>Select Document</DropdownMenuLabel>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onClick={() => handleGenerateDocument(order, "contractor-agreement")}>
                                                        <FileText className="mr-2 h-4 w-4" />
                                                        Contractor Agreement
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onClick={() => handleGenerateDocument(order, "client-services")}>
                                                        <FileCheck className="mr-2 h-4 w-4" />
                                                        Service Agreement
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onClick={() => handleGenerateDocument(order, "vehicle-investment")}>
                                                        <FileSpreadsheet className="mr-2 h-4 w-4" />
                                                        Investment Agreement
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </main>

            <Footer />
        </div>
    );
};

export default EmployeeDashboard;
